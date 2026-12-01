package config

import (
	"os"
	"strconv"
	"strings"
)

type Config struct {
	Port               string
	DBPath             string
	MLServiceURL       string
	DemoDir            string
	TestUploadDir      string
	MaxUploadMB        int64
	AuthRequired       bool
	PublicBaseURL      string
	FrontendBaseURL    string
	GoogleClientID     string
	GoogleClientSecret string
	GitHubClientID     string
	GitHubClientSecret string
	CookieSecure       bool
}

func Load() Config {
	maxMB := int64(25)
	if v := os.Getenv("MAX_UPLOAD_MB"); v != "" {
		if parsed, err := strconv.ParseInt(v, 10, 64); err == nil && parsed > 0 {
			maxMB = parsed
		}
	}

	publicBase := strings.TrimRight(getEnv("PUBLIC_BASE_URL", "http://localhost:8080"), "/")
	frontendBase := strings.TrimRight(os.Getenv("FRONTEND_BASE_URL"), "/")

	authRequired := false
	if v := strings.TrimSpace(strings.ToLower(os.Getenv("AUTH_REQUIRED"))); v != "" {
		authRequired = v == "true" || v == "1" || v == "yes"
	}

	cookieSecure := strings.HasPrefix(strings.ToLower(publicBase), "https://")
	if v := strings.TrimSpace(strings.ToLower(os.Getenv("COOKIE_SECURE"))); v != "" {
		cookieSecure = v == "true" || v == "1" || v == "yes"
	}

	return Config{
		Port:               getEnv("PORT", "8080"),
		DBPath:             getEnv("DB_PATH", "../../data/storage/svara.db"),
		MLServiceURL:       getEnv("ML_SERVICE_URL", "http://127.0.0.1:8001"),
		DemoDir:            getEnv("DEMO_DIR", "../../data/demo"),
		TestUploadDir:      getEnv("TEST_UPLOAD_DIR", "../../data/test_upload"),
		MaxUploadMB:        maxMB,
		AuthRequired:       authRequired,
		PublicBaseURL:      publicBase,
		FrontendBaseURL:    frontendBase,
		GoogleClientID:     strings.TrimSpace(os.Getenv("GOOGLE_CLIENT_ID")),
		GoogleClientSecret: strings.TrimSpace(os.Getenv("GOOGLE_CLIENT_SECRET")),
		GitHubClientID:     strings.TrimSpace(os.Getenv("GITHUB_CLIENT_ID")),
		GitHubClientSecret: strings.TrimSpace(os.Getenv("GITHUB_CLIENT_SECRET")),
		CookieSecure:       cookieSecure,
	}
}

func getEnv(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}
