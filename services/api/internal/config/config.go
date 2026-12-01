package config

import (
	"os"
	"strconv"
)

type Config struct {
	Port          string
	DBPath        string
	MLServiceURL  string
	DemoDir       string
	TestUploadDir string
	MaxUploadMB   int64
}

func Load() Config {
	maxMB := int64(25)
	if v := os.Getenv("MAX_UPLOAD_MB"); v != "" {
		if parsed, err := strconv.ParseInt(v, 10, 64); err == nil && parsed > 0 {
			maxMB = parsed
		}
	}
	return Config{
		Port:          getEnv("PORT", "8080"),
		DBPath:        getEnv("DB_PATH", "../../data/storage/svara.db"),
		MLServiceURL:  getEnv("ML_SERVICE_URL", "http://127.0.0.1:8001"),
		DemoDir:       getEnv("DEMO_DIR", "../../data/demo"),
		TestUploadDir: getEnv("TEST_UPLOAD_DIR", "../../data/test_upload"),
		MaxUploadMB:   maxMB,
	}
}

func getEnv(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}
