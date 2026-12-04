package handler

import (
	"context"
	"crypto/rand"
	"crypto/subtle"
	"encoding/base64"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"

	"github.com/iltizamhasan3/svara-ai/services/api/internal/auth"
	"github.com/iltizamhasan3/svara-ai/services/api/internal/db"
	"github.com/iltizamhasan3/svara-ai/services/api/internal/service"
)

const (
	sessionCookieName    = "svara_session"
	oauthStateCookieName = "svara_oauth_state"
	oauthNextCookieName  = "svara_oauth_next"
	sessionTTL           = 7 * 24 * time.Hour
)

type ctxKey string

const userContextKey ctxKey = "svara_auth_user"

func currentUser(ctx context.Context) *db.User {
	u, _ := ctx.Value(userContextKey).(*db.User)
	return u
}

func randomStateToken() (string, error) {
	buf := make([]byte, 24)
	if _, err := rand.Read(buf); err != nil {
		return "", err
	}
	return base64.RawURLEncoding.EncodeToString(buf), nil
}

func sanitizeNextPath(raw string) string {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" ||
		!strings.HasPrefix(trimmed, "/") ||
		strings.HasPrefix(trimmed, "//") ||
		strings.Contains(trimmed, "\\") ||
		strings.Contains(trimmed, "..") {
		return "/workspace"
	}
	for _, r := range trimmed {
		if r < 0x20 || r == 0x7f {
			return "/workspace"
		}
	}
	return trimmed
}

func (s *Server) cookieSameSite() http.SameSite {
	if s.authMgr != nil && s.authMgr.FrontendBaseURL != "" && s.authMgr.CookieSecure {
		return http.SameSiteNoneMode
	}
	return http.SameSiteLaxMode
}

func (s *Server) cookieSecure() bool {
	return s.authMgr != nil && s.authMgr.CookieSecure
}

func (s *Server) frontendRedirectURL(path string) string {
	clean := sanitizeNextPath(path)
	if s.authMgr != nil && s.authMgr.FrontendBaseURL != "" {
		return s.authMgr.FrontendBaseURL + clean
	}
	return clean
}

func (s *Server) authContextMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if s.store != nil {
			if c, err := r.Cookie(sessionCookieName); err == nil && c.Value != "" {
				if user, err := s.store.GetUserByAuthToken(r.Context(), c.Value); err == nil && user != nil {
					ctx := context.WithValue(r.Context(), userContextKey, user)
					ctx = service.WithUserID(ctx, user.ID)
					next.ServeHTTP(w, r.WithContext(ctx))
					return
				}
			}
		}
		next.ServeHTTP(w, r)
	})
}

func (s *Server) requireAuth(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if s.authRequired && currentUser(r.Context()) == nil {
			writeError(w, http.StatusUnauthorized, "Silakan login dengan Google atau GitHub terlebih dahulu untuk membuat atau mengubah analisis.")
			return
		}
		next.ServeHTTP(w, r)
	})
}

func (s *Server) handleAuthMe(w http.ResponseWriter, r *http.Request) {
	user := currentUser(r.Context())
	providers := map[string]bool{"google": false, "github": false}
	if s.authMgr != nil {
		providers = s.authMgr.ProvidersStatus()
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"authenticated": user != nil,
		"auth_required": s.authRequired,
		"user":          user,
		"providers":     providers,
	})
}

func (s *Server) handleOAuthStart(w http.ResponseWriter, r *http.Request) {
	provider := strings.ToLower(strings.TrimSpace(chi.URLParam(r, "provider")))
	nextPath := sanitizeNextPath(r.URL.Query().Get("next"))
	if s.authMgr == nil {
		http.Redirect(w, r, s.frontendRedirectURL("/login?error=oauth_unavailable"), http.StatusFound)
		return
	}

	state, err := randomStateToken()
	if err != nil {
		http.Redirect(w, r, s.frontendRedirectURL("/login?error=state_error"), http.StatusFound)
		return
	}

	authURL, err := s.authMgr.AuthorizationURL(provider, state)
	if err != nil {
		q := url.Values{}
		if err == auth.ErrProviderNotConfig {
			q.Set("error", "provider_not_configured")
		} else {
			q.Set("error", "unsupported_provider")
		}
		q.Set("provider", provider)
		http.Redirect(w, r, s.frontendRedirectURL("/login?"+q.Encode()), http.StatusFound)
		return
	}

	http.SetCookie(w, &http.Cookie{
		Name:     oauthStateCookieName,
		Value:    state,
		Path:     "/",
		MaxAge:   600,
		HttpOnly: true,
		Secure:   s.cookieSecure(),
		SameSite: http.SameSiteLaxMode,
	})
	http.SetCookie(w, &http.Cookie{
		Name:     oauthNextCookieName,
		Value:    nextPath,
		Path:     "/",
		MaxAge:   600,
		HttpOnly: true,
		Secure:   s.cookieSecure(),
		SameSite: http.SameSiteLaxMode,
	})
	http.Redirect(w, r, authURL, http.StatusFound)
}

func (s *Server) handleOAuthCallback(w http.ResponseWriter, r *http.Request) {
	provider := strings.ToLower(strings.TrimSpace(chi.URLParam(r, "provider")))

	// Always clear short-lived OAuth cookies.
	clearCookie := func(name string) {
		http.SetCookie(w, &http.Cookie{
			Name:     name,
			Value:    "",
			Path:     "/",
			MaxAge:   -1,
			HttpOnly: true,
			Secure:   s.cookieSecure(),
			SameSite: http.SameSiteLaxMode,
		})
	}

	nextPath := "/workspace"
	if nc, err := r.Cookie(oauthNextCookieName); err == nil {
		nextPath = sanitizeNextPath(nc.Value)
	}
	stateCookie, err := r.Cookie(oauthStateCookieName)
	clearCookie(oauthStateCookieName)
	clearCookie(oauthNextCookieName)

	if oauthErr := strings.TrimSpace(r.URL.Query().Get("error")); oauthErr != "" {
		http.Redirect(w, r, s.frontendRedirectURL("/login?error="+url.QueryEscape(oauthErr)), http.StatusFound)
		return
	}

	stateParam := r.URL.Query().Get("state")
	code := strings.TrimSpace(r.URL.Query().Get("code"))
	if err != nil || stateCookie.Value == "" || stateParam == "" ||
		subtle.ConstantTimeCompare([]byte(stateCookie.Value), []byte(stateParam)) != 1 || code == "" {
		http.Redirect(w, r, s.frontendRedirectURL("/login?error=invalid_state"), http.StatusFound)
		return
	}

	if s.authMgr == nil || s.store == nil {
		http.Redirect(w, r, s.frontendRedirectURL("/login?error=oauth_unavailable"), http.StatusFound)
		return
	}

	profile, err := s.authMgr.ExchangeAndFetchProfile(r.Context(), provider, code)
	if err != nil {
		http.Redirect(w, r, s.frontendRedirectURL("/login?error=exchange_failed"), http.StatusFound)
		return
	}

	user, err := s.store.UpsertOAuthUser(
		r.Context(),
		profile.Provider,
		profile.ProviderUserID,
		profile.Email,
		profile.Name,
		profile.AvatarURL,
	)
	if err != nil {
		http.Redirect(w, r, s.frontendRedirectURL("/login?error=user_save_failed"), http.StatusFound)
		return
	}

	rawToken, expiresAt, err := s.store.CreateAuthSession(r.Context(), user.ID, sessionTTL)
	if err != nil {
		http.Redirect(w, r, s.frontendRedirectURL("/login?error=session_failed"), http.StatusFound)
		return
	}

	http.SetCookie(w, &http.Cookie{
		Name:     sessionCookieName,
		Value:    rawToken,
		Path:     "/",
		Expires:  expiresAt,
		MaxAge:   int(sessionTTL.Seconds()),
		HttpOnly: true,
		Secure:   s.cookieSecure(),
		SameSite: s.cookieSameSite(),
	})
	http.Redirect(w, r, s.frontendRedirectURL(nextPath), http.StatusFound)
}

func (s *Server) handleAuthLogout(w http.ResponseWriter, r *http.Request) {
	if s.store != nil {
		if c, err := r.Cookie(sessionCookieName); err == nil && c.Value != "" {
			_ = s.store.DeleteAuthSession(r.Context(), c.Value)
		}
	}
	http.SetCookie(w, &http.Cookie{
		Name:     sessionCookieName,
		Value:    "",
		Path:     "/",
		MaxAge:   -1,
		HttpOnly: true,
		Secure:   s.cookieSecure(),
		SameSite: s.cookieSameSite(),
	})
	w.WriteHeader(http.StatusNoContent)
}
