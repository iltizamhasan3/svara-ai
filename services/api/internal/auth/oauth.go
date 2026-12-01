package auth

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"
)

var (
	ErrUnsupportedProvider = errors.New("provider OAuth tidak didukung")
	ErrProviderNotConfig   = errors.New("provider OAuth belum dikonfigurasi di environment server")
)

type ProviderConfig struct {
	ClientID     string
	ClientSecret string
	AuthURL      string
	TokenURL     string
	UserInfoURL  string
	EmailsURL    string
}

type OAuthProfile struct {
	Provider       string
	ProviderUserID string
	Email          string
	Name           string
	AvatarURL      string
}

type Manager struct {
	PublicBaseURL   string
	FrontendBaseURL string
	CookieSecure    bool
	HTTPClient      *http.Client
	Google          ProviderConfig
	GitHub          ProviderConfig
}

func NewManager(publicBaseURL, frontendBaseURL string, cookieSecure bool, googleID, googleSecret, githubID, githubSecret string) *Manager {
	return &Manager{
		PublicBaseURL:   strings.TrimRight(publicBaseURL, "/"),
		FrontendBaseURL: strings.TrimRight(frontendBaseURL, "/"),
		CookieSecure:    cookieSecure,
		HTTPClient:      &http.Client{Timeout: 15 * time.Second},
		Google: ProviderConfig{
			ClientID:     googleID,
			ClientSecret: googleSecret,
			AuthURL:      "https://accounts.google.com/o/oauth2/v2/auth",
			TokenURL:     "https://oauth2.googleapis.com/token",
			UserInfoURL:  "https://www.googleapis.com/oauth2/v2/userinfo",
		},
		GitHub: ProviderConfig{
			ClientID:     githubID,
			ClientSecret: githubSecret,
			AuthURL:      "https://github.com/login/oauth/authorize",
			TokenURL:     "https://github.com/login/oauth/access_token",
			UserInfoURL:  "https://api.github.com/user",
			EmailsURL:    "https://api.github.com/user/emails",
		},
	}
}

func (m *Manager) ProvidersStatus() map[string]bool {
	if m == nil {
		return map[string]bool{"google": false, "github": false}
	}
	return map[string]bool{
		"google": m.Google.ClientID != "" && m.Google.ClientSecret != "",
		"github": m.GitHub.ClientID != "" && m.GitHub.ClientSecret != "",
	}
}

func (m *Manager) providerConfig(provider string) (ProviderConfig, error) {
	switch strings.ToLower(provider) {
	case "google":
		if m.Google.ClientID == "" || m.Google.ClientSecret == "" {
			return ProviderConfig{}, ErrProviderNotConfig
		}
		return m.Google, nil
	case "github":
		if m.GitHub.ClientID == "" || m.GitHub.ClientSecret == "" {
			return ProviderConfig{}, ErrProviderNotConfig
		}
		return m.GitHub, nil
	default:
		return ProviderConfig{}, ErrUnsupportedProvider
	}
}

func (m *Manager) RedirectURI(provider string) string {
	return fmt.Sprintf("%s/api/v1/auth/callback/%s", m.PublicBaseURL, strings.ToLower(provider))
}

func (m *Manager) AuthorizationURL(provider, state string) (string, error) {
	cfg, err := m.providerConfig(provider)
	if err != nil {
		return "", err
	}
	q := url.Values{}
	q.Set("client_id", cfg.ClientID)
	q.Set("redirect_uri", m.RedirectURI(provider))
	q.Set("response_type", "code")
	q.Set("state", state)
	if strings.ToLower(provider) == "google" {
		q.Set("scope", "openid email profile")
		q.Set("prompt", "select_account")
	} else {
		q.Set("scope", "read:user user:email")
	}
	return cfg.AuthURL + "?" + q.Encode(), nil
}

func (m *Manager) ExchangeAndFetchProfile(ctx context.Context, provider, code string) (OAuthProfile, error) {
	prov := strings.ToLower(provider)
	cfg, err := m.providerConfig(prov)
	if err != nil {
		return OAuthProfile{}, err
	}
	token, err := m.exchangeCode(ctx, prov, cfg, code)
	if err != nil {
		return OAuthProfile{}, err
	}
	if prov == "google" {
		return m.fetchGoogleProfile(ctx, cfg, token)
	}
	return m.fetchGitHubProfile(ctx, cfg, token)
}

func (m *Manager) exchangeCode(ctx context.Context, provider string, cfg ProviderConfig, code string) (string, error) {
	form := url.Values{}
	form.Set("client_id", cfg.ClientID)
	form.Set("client_secret", cfg.ClientSecret)
	form.Set("code", code)
	form.Set("redirect_uri", m.RedirectURI(provider))
	if provider == "google" {
		form.Set("grant_type", "authorization_code")
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, cfg.TokenURL, strings.NewReader(form.Encode()))
	if err != nil {
		return "", err
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	req.Header.Set("Accept", "application/json")

	resp, err := m.HTTPClient.Do(req)
	if err != nil {
		return "", fmt.Errorf("gagal menukar kode OAuth: %w", err)
	}
	defer resp.Body.Close()

	body, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if resp.StatusCode >= 400 {
		return "", fmt.Errorf("token endpoint mengembalikan status %d", resp.StatusCode)
	}

	var parsed struct {
		AccessToken string `json:"access_token"`
		Error       string `json:"error"`
		ErrorDesc   string `json:"error_description"`
	}
	if err := json.Unmarshal(body, &parsed); err != nil {
		return "", fmt.Errorf("respons token OAuth tidak valid: %w", err)
	}
	if parsed.Error != "" {
		return "", fmt.Errorf("OAuth error: %s", parsed.Error)
	}
	if parsed.AccessToken == "" {
		return "", errors.New("access_token OAuth kosong")
	}
	return parsed.AccessToken, nil
}

func (m *Manager) fetchGoogleProfile(ctx context.Context, cfg ProviderConfig, accessToken string) (OAuthProfile, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, cfg.UserInfoURL, nil)
	if err != nil {
		return OAuthProfile{}, err
	}
	req.Header.Set("Authorization", "Bearer "+accessToken)
	req.Header.Set("Accept", "application/json")

	resp, err := m.HTTPClient.Do(req)
	if err != nil {
		return OAuthProfile{}, fmt.Errorf("gagal membaca profil Google: %w", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 400 {
		return OAuthProfile{}, fmt.Errorf("Google userinfo status %d", resp.StatusCode)
	}

	var data struct {
		ID      string `json:"id"`
		Sub     string `json:"sub"`
		Email   string `json:"email"`
		Name    string `json:"name"`
		Picture string `json:"picture"`
	}
	if err := json.NewDecoder(io.LimitReader(resp.Body, 1<<20)).Decode(&data); err != nil {
		return OAuthProfile{}, err
	}
	uid := data.ID
	if uid == "" {
		uid = data.Sub
	}
	if uid == "" {
		return OAuthProfile{}, errors.New("ID akun Google kosong")
	}
	name := strings.TrimSpace(data.Name)
	if name == "" {
		name = data.Email
	}
	return OAuthProfile{
		Provider:       "google",
		ProviderUserID: uid,
		Email:          strings.TrimSpace(data.Email),
		Name:           name,
		AvatarURL:      strings.TrimSpace(data.Picture),
	}, nil
}

func (m *Manager) fetchGitHubProfile(ctx context.Context, cfg ProviderConfig, accessToken string) (OAuthProfile, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, cfg.UserInfoURL, nil)
	if err != nil {
		return OAuthProfile{}, err
	}
	req.Header.Set("Authorization", "Bearer "+accessToken)
	req.Header.Set("Accept", "application/vnd.github+json")
	req.Header.Set("User-Agent", "svara-ai-oauth")

	resp, err := m.HTTPClient.Do(req)
	if err != nil {
		return OAuthProfile{}, fmt.Errorf("gagal membaca profil GitHub: %w", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 400 {
		return OAuthProfile{}, fmt.Errorf("GitHub user API status %d", resp.StatusCode)
	}

	var data struct {
		ID        int64  `json:"id"`
		Login     string `json:"login"`
		Name      string `json:"name"`
		Email     string `json:"email"`
		AvatarURL string `json:"avatar_url"`
	}
	if err := json.NewDecoder(io.LimitReader(resp.Body, 1<<20)).Decode(&data); err != nil {
		return OAuthProfile{}, err
	}
	if data.ID == 0 {
		return OAuthProfile{}, errors.New("ID akun GitHub kosong")
	}

	email := strings.TrimSpace(data.Email)
	if email == "" && cfg.EmailsURL != "" {
		email = m.fetchGitHubPrimaryEmail(ctx, cfg.EmailsURL, accessToken)
	}
	name := strings.TrimSpace(data.Name)
	if name == "" {
		name = data.Login
	}
	return OAuthProfile{
		Provider:       "github",
		ProviderUserID: strconv.FormatInt(data.ID, 10),
		Email:          email,
		Name:           name,
		AvatarURL:      strings.TrimSpace(data.AvatarURL),
	}, nil
}

func (m *Manager) fetchGitHubPrimaryEmail(ctx context.Context, emailsURL, accessToken string) string {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, emailsURL, nil)
	if err != nil {
		return ""
	}
	req.Header.Set("Authorization", "Bearer "+accessToken)
	req.Header.Set("Accept", "application/vnd.github+json")
	req.Header.Set("User-Agent", "svara-ai-oauth")

	resp, err := m.HTTPClient.Do(req)
	if err != nil {
		return ""
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 400 {
		return ""
	}

	var emails []struct {
		Email    string `json:"email"`
		Primary  bool   `json:"primary"`
		Verified bool   `json:"verified"`
	}
	if err := json.NewDecoder(io.LimitReader(resp.Body, 1<<20)).Decode(&emails); err != nil {
		return ""
	}
	for _, e := range emails {
		if e.Primary && e.Verified && e.Email != "" {
			return strings.TrimSpace(e.Email)
		}
	}
	for _, e := range emails {
		if e.Verified && e.Email != "" {
			return strings.TrimSpace(e.Email)
		}
	}
	return ""
}
