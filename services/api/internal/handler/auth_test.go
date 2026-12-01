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

func TestMultiUserSessionIsolation(t *testing.T) {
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

	oauthMock := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/github/token":
			_ = json.NewEncoder(w).Encode(map[string]string{"access_token": "gh_user_a"})
		case "/github/user":
			_ = json.NewEncoder(w).Encode(map[string]any{
				"id": 1001, "login": "user_a", "name": "User A", "email": "a@example.com",
			})
		case "/google/token":
			_ = json.NewEncoder(w).Encode(map[string]string{"access_token": "goog_user_b"})
		case "/google/userinfo":
			_ = json.NewEncoder(w).Encode(map[string]any{
				"id": "goog-2002", "email": "b@example.com", "name": "User B",
			})
		default:
			http.NotFound(w, r)
		}
	}))
	defer oauthMock.Close()

	broker := service.NewEventBroker()
	svc := service.NewAnalysisService(store, &mockMLClient{}, broker, demoDir)

	authMgr := auth.NewManager("http://localhost:8080", "", false, "gid", "gsec", "ghid", "ghsec")
	authMgr.GitHub.AuthURL = oauthMock.URL + "/github/authorize"
	authMgr.GitHub.TokenURL = oauthMock.URL + "/github/token"
	authMgr.GitHub.UserInfoURL = oauthMock.URL + "/github/user"
	authMgr.Google.AuthURL = oauthMock.URL + "/google/authorize"
	authMgr.Google.TokenURL = oauthMock.URL + "/google/token"
	authMgr.Google.UserInfoURL = oauthMock.URL + "/google/userinfo"

	appServer := httptest.NewServer(NewRouterWithAuth(svc, 10, store, authMgr, true))
	defer appServer.Close()
	authMgr.PublicBaseURL = appServer.URL

	newClient := func() *http.Client {
		jar, _ := cookiejar.New(nil)
		return &http.Client{
			Jar: jar,
			CheckRedirect: func(_ *http.Request, _ []*http.Request) error {
				return http.ErrUseLastResponse
			},
		}
	}
	login := func(c *http.Client, provider string) {
		t.Helper()
		resp, err := c.Get(appServer.URL + "/api/v1/auth/" + provider + "?next=/workspace")
		if err != nil || resp.StatusCode != http.StatusFound {
			t.Fatalf("%s start failed: %v %v", provider, resp, err)
		}
		loc, _ := url.Parse(resp.Header.Get("Location"))
		_ = resp.Body.Close()
		cb, err := c.Get(appServer.URL + "/api/v1/auth/callback/" + provider + "?state=" + url.QueryEscape(loc.Query().Get("state")) + "&code=ok")
		if err != nil || cb.StatusCode != http.StatusFound || cb.Header.Get("Location") != "/workspace" {
			t.Fatalf("%s callback failed: %v %v", provider, cb, err)
		}
		_ = cb.Body.Close()
	}

	clientA := newClient()
	clientB := newClient()
	login(clientA, "github")
	login(clientB, "google")

	// User A creates a session.
	resp, err := clientA.Post(
		appServer.URL+"/api/v1/sessions",
		"application/json",
		bytes.NewBufferString(`{"preset":"demo_restoran.csv","name":"User A Private Session"}`),
	)
	if err != nil || resp.StatusCode != http.StatusCreated {
		t.Fatalf("User A create session failed: %v %v", resp, err)
	}
	var created db.Session
	_ = json.NewDecoder(resp.Body).Decode(&created)
	_ = resp.Body.Close()
	if created.ID == "" || created.UserID == "" {
		t.Fatalf("expected session id and user_id to be populated, got %+v", created)
	}

	// User A sees 1 session; User B sees 0 sessions.
	resp, _ = clientA.Get(appServer.URL + "/api/v1/sessions")
	var listA struct {
		Sessions []db.Session `json:"sessions"`
	}
	_ = json.NewDecoder(resp.Body).Decode(&listA)
	_ = resp.Body.Close()
	if len(listA.Sessions) != 1 || listA.Sessions[0].ID != created.ID {
		t.Fatalf("User A expected 1 session, got %+v", listA.Sessions)
	}

	resp, _ = clientB.Get(appServer.URL + "/api/v1/sessions")
	var listB struct {
		Sessions []db.Session `json:"sessions"`
	}
	_ = json.NewDecoder(resp.Body).Decode(&listB)
	_ = resp.Body.Close()
	if len(listB.Sessions) != 0 {
		t.Fatalf("User B expected 0 sessions (isolated from User A), got %+v", listB.Sessions)
	}

	// User B executive summary is also isolated (0 sessions).
	resp, _ = clientB.Get(appServer.URL + "/api/v1/executive")
	var execB service.ExecutiveSummary
	_ = json.NewDecoder(resp.Body).Decode(&execB)
	_ = resp.Body.Close()
	if execB.TotalSessions != 0 {
		t.Fatalf("User B executive summary leaked User A sessions: %+v", execB)
	}

	// User B gets 404 on every direct endpoint targeting User A's session ID.
	checks := []struct {
		method string
		path   string
		body   string
	}{
		{http.MethodGet, "/api/v1/sessions/" + created.ID, ""},
		{http.MethodPatch, "/api/v1/sessions/" + created.ID, `{"name":"Hijacked"}`},
		{http.MethodDelete, "/api/v1/sessions/" + created.ID, ""},
		{http.MethodGet, "/api/v1/sessions/" + created.ID + "/dashboard", ""},
		{http.MethodGet, "/api/v1/sessions/" + created.ID + "/events", ""},
		{http.MethodGet, "/api/v1/sessions/" + created.ID + "/export?format=csv", ""},
		{http.MethodPost, "/api/v1/sessions/" + created.ID + "/discover-aspects", ""},
	}
	for _, tc := range checks {
		req, _ := http.NewRequest(tc.method, appServer.URL+tc.path, strings.NewReader(tc.body))
		if tc.body != "" {
			req.Header.Set("Content-Type", "application/json")
		}
		r, err := clientB.Do(req)
		if err != nil {
			t.Fatalf("%s %s error: %v", tc.method, tc.path, err)
		}
		_ = r.Body.Close()
		if r.StatusCode != http.StatusNotFound {
			t.Fatalf("User B %s %s expected 404 Not Found, got %d", tc.method, tc.path, r.StatusCode)
		}
	}

	// User A can still access and delete their own session.
	resp, _ = clientA.Get(appServer.URL + "/api/v1/sessions/" + created.ID)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("User A GET own session expected 200, got %d", resp.StatusCode)
	}
	_ = resp.Body.Close()

	delReq, _ := http.NewRequest(http.MethodDelete, appServer.URL+"/api/v1/sessions/"+created.ID, nil)
	delResp, err := clientA.Do(delReq)
	if err != nil || delResp.StatusCode != http.StatusNoContent {
		t.Fatalf("User A DELETE own session expected 204, got %v %v", delResp, err)
	}
	_ = delResp.Body.Close()
}
