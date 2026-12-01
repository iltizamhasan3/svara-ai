package handler

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/cookiejar"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/iltizamhasan3/svara-ai/services/api/internal/auth"
	"github.com/iltizamhasan3/svara-ai/services/api/internal/db"
	"github.com/iltizamhasan3/svara-ai/services/api/internal/service"
)

func TestOAuthGuestWriteBlockedAndFullLoginFlow(t *testing.T) {
	store, err := db.Open(":memory:")
	if err != nil {
		t.Fatalf("open db: %v", err)
	}
	defer store.Close()

	demoDir := t.TempDir()
	csvContent := "id,feedback\n1,Makanannya enak tapi pelayanannya lambat.\n"
	if err := os.WriteFile(filepath.Join(demoDir, "demo_restoran.csv"), []byte(csvContent), 0o644); err != nil {
		t.Fatalf("write demo: %v", err)
	}

	// Mock GitHub & Google OAuth endpoints.
	oauthMock := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/github/token":
			_ = json.NewEncoder(w).Encode(map[string]string{"access_token": "gh_test_token"})
		case "/github/user":
			if r.Header.Get("Authorization") != "Bearer gh_test_token" {
				http.Error(w, "unauthorized", http.StatusUnauthorized)
				return
			}
			_ = json.NewEncoder(w).Encode(map[string]any{
				"id":         123456,
				"login":      "iltizamhasan3",
				"name":       "Azzam",
				"email":      "",
				"avatar_url": "https://avatars.githubusercontent.com/u/123456",
			})
		case "/github/emails":
			_ = json.NewEncoder(w).Encode([]map[string]any{
				{"email": "iltizam.hasan@gmail.com", "primary": true, "verified": true},
			})
		case "/google/token":
			_ = json.NewEncoder(w).Encode(map[string]string{"access_token": "goog_test_token"})
		case "/google/userinfo":
			_ = json.NewEncoder(w).Encode(map[string]any{
				"id":      "goog-999",
				"email":   "azzam@example.com",
				"name":    "Azzam Google",
				"picture": "https://lh3.googleusercontent.com/test",
			})
		default:
			http.NotFound(w, r)
		}
	}))
	defer oauthMock.Close()

	broker := service.NewEventBroker()
	svc := service.NewAnalysisService(store, &mockMLClient{}, broker, demoDir)

	var appServer *httptest.Server
	authMgr := auth.NewManager("http://localhost:8080", "", false, "gid", "gsec", "ghid", "ghsec")
	authMgr.GitHub.AuthURL = oauthMock.URL + "/github/authorize"
	authMgr.GitHub.TokenURL = oauthMock.URL + "/github/token"
	authMgr.GitHub.UserInfoURL = oauthMock.URL + "/github/user"
	authMgr.GitHub.EmailsURL = oauthMock.URL + "/github/emails"
	authMgr.Google.AuthURL = oauthMock.URL + "/google/authorize"
	authMgr.Google.TokenURL = oauthMock.URL + "/google/token"
	authMgr.Google.UserInfoURL = oauthMock.URL + "/google/userinfo"

	appServer = httptest.NewServer(NewRouterWithAuth(svc, 10, store, authMgr, true))
	defer appServer.Close()
	authMgr.PublicBaseURL = appServer.URL

	jar, _ := cookiejar.New(nil)
	client := &http.Client{
		Jar: jar,
		CheckRedirect: func(_ *http.Request, _ []*http.Request) error {
			return http.ErrUseLastResponse
		},
	}

	// 1. Guest CANNOT access /api/v1/sessions or /api/v1/executive (401), but CAN read /health & /auth/me.
	resp, err := client.Get(appServer.URL + "/api/v1/sessions")
	if err != nil || resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("guest list sessions expected 401, got %v err=%v", resp, err)
	}
	_ = resp.Body.Close()

	resp, err = client.Get(appServer.URL + "/api/v1/executive")
	if err != nil || resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("guest executive expected 401, got %v err=%v", resp, err)
	}
	_ = resp.Body.Close()

	resp, err = client.Get(appServer.URL + "/api/v1/auth/me")
	if err != nil || resp.StatusCode != http.StatusOK {
		t.Fatalf("guest auth/me failed: %v %v", resp, err)
	}
	var me map[string]any
	_ = json.NewDecoder(resp.Body).Decode(&me)
	_ = resp.Body.Close()
	if me["authenticated"] != false || me["auth_required"] != true {
		t.Fatalf("unexpected guest auth/me: %+v", me)
	}

	// 2. Guest CANNOT create an analysis session (401 Unauthorized).
	resp, err = client.Post(
		appServer.URL+"/api/v1/sessions",
		"application/json",
		bytes.NewBufferString(`{"preset":"demo_restoran.csv","name":"Guest Try"}`),
	)
	if err != nil || resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("guest POST /sessions expected 401, got %v err=%v", resp, err)
	}
	_ = resp.Body.Close()

	// 3. Start GitHub OAuth flow.
	resp, err = client.Get(appServer.URL + "/api/v1/auth/github?next=/analyses/new")
	if err != nil || resp.StatusCode != http.StatusFound {
		t.Fatalf("oauth start expected 302, got %v err=%v", resp, err)
	}
	loc, err := url.Parse(resp.Header.Get("Location"))
	_ = resp.Body.Close()
	if err != nil {
		t.Fatalf("invalid redirect location: %v", err)
	}
	state := loc.Query().Get("state")
	if state == "" {
		t.Fatalf("expected non-empty state in redirect: %s", loc.String())
	}

	// 4. Callback with invalid state must fail safely.
	resp, err = client.Get(appServer.URL + "/api/v1/auth/callback/github?state=tampered&code=xyz")
	if err != nil || resp.StatusCode != http.StatusFound || !strings.Contains(resp.Header.Get("Location"), "error=invalid_state") {
		t.Fatalf("expected invalid_state redirect, got %v loc=%s", resp, resp.Header.Get("Location"))
	}
	_ = resp.Body.Close()

	// 5. Restart OAuth flow and complete valid callback.
	resp, err = client.Get(appServer.URL + "/api/v1/auth/github?next=/analyses/new")
	if err != nil || resp.StatusCode != http.StatusFound {
		t.Fatalf("oauth restart expected 302, got %v", resp)
	}
	loc, _ = url.Parse(resp.Header.Get("Location"))
	_ = resp.Body.Close()
	state = loc.Query().Get("state")

	resp, err = client.Get(appServer.URL + "/api/v1/auth/callback/github?state=" + url.QueryEscape(state) + "&code=valid-code")
	if err != nil || resp.StatusCode != http.StatusFound || resp.Header.Get("Location") != "/analyses/new" {
		t.Fatalf("expected redirect to /analyses/new, got status=%d loc=%s err=%v", resp.StatusCode, resp.Header.Get("Location"), err)
	}
	_ = resp.Body.Close()

	// 6. Authenticated /auth/me returns user profile with primary GitHub email.
	resp, err = client.Get(appServer.URL + "/api/v1/auth/me")
	if err != nil || resp.StatusCode != http.StatusOK {
		t.Fatalf("authenticated auth/me failed: %v %v", resp, err)
	}
	var authMe struct {
		Authenticated bool     `json:"authenticated"`
		User          *db.User `json:"user"`
	}
	_ = json.NewDecoder(resp.Body).Decode(&authMe)
	_ = resp.Body.Close()
	if !authMe.Authenticated || authMe.User == nil || authMe.User.Email != "iltizam.hasan@gmail.com" || authMe.User.Provider != "github" {
		t.Fatalf("unexpected authenticated user: %+v", authMe)
	}

	// 7. Authenticated user CAN create an analysis session (201 Created).
	resp, err = client.Post(
		appServer.URL+"/api/v1/sessions",
		"application/json",
		bytes.NewBufferString(`{"preset":"demo_restoran.csv","name":"Authed Session"}`),
	)
	if err != nil || resp.StatusCode != http.StatusCreated {
		t.Fatalf("authenticated POST /sessions expected 201, got %v err=%v", resp, err)
	}
	_ = resp.Body.Close()

	// 8. Logout invalidates session and blocks writes again.
	resp, err = client.Post(appServer.URL+"/api/v1/auth/logout", "application/json", nil)
	if err != nil || resp.StatusCode != http.StatusNoContent {
		t.Fatalf("logout expected 204, got %v err=%v", resp, err)
	}
	_ = resp.Body.Close()

	resp, err = client.Post(
		appServer.URL+"/api/v1/sessions",
		"application/json",
		bytes.NewBufferString(`{"preset":"demo_restoran.csv","name":"After Logout"}`),
	)
	if err != nil || resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("post-logout POST /sessions expected 401, got %v err=%v", resp, err)
	}
	_ = resp.Body.Close()

	// 9. Verify Google OAuth callback works too.
	resp, err = client.Get(appServer.URL + "/api/v1/auth/google?next=/workspace")
	if err != nil || resp.StatusCode != http.StatusFound {
		t.Fatalf("google oauth start expected 302, got %v", resp)
	}
	loc, _ = url.Parse(resp.Header.Get("Location"))
	_ = resp.Body.Close()
	resp, err = client.Get(appServer.URL + "/api/v1/auth/callback/google?state=" + url.QueryEscape(loc.Query().Get("state")) + "&code=g-code")
	if err != nil || resp.StatusCode != http.StatusFound || resp.Header.Get("Location") != "/workspace" {
		t.Fatalf("google callback failed: status=%d loc=%s", resp.StatusCode, resp.Header.Get("Location"))
	}
	_ = resp.Body.Close()
}
