package main

import (
	"context"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/iltizamhasan3/svara-ai/services/api/internal/auth"
	"github.com/iltizamhasan3/svara-ai/services/api/internal/config"
	"github.com/iltizamhasan3/svara-ai/services/api/internal/db"
	"github.com/iltizamhasan3/svara-ai/services/api/internal/handler"
	"github.com/iltizamhasan3/svara-ai/services/api/internal/mlclient"
	"github.com/iltizamhasan3/svara-ai/services/api/internal/service"
)

func main() {
	cfg := config.Load()

	store, err := db.Open(cfg.DBPath)
	if err != nil {
		log.Fatalf("failed to open sqlite db: %v", err)
	}
	defer store.Close()

	ml := mlclient.NewHTTPClient(cfg.MLServiceURL)
	broker := service.NewEventBroker()
	svc := service.NewAnalysisService(store, ml, broker, cfg.DemoDir)
	svc.SetTestUploadDir(cfg.TestUploadDir)
	authMgr := auth.NewManager(
		cfg.PublicBaseURL,
		cfg.FrontendBaseURL,
		cfg.CookieSecure,
		cfg.GoogleClientID,
		cfg.GoogleClientSecret,
		cfg.GitHubClientID,
		cfg.GitHubClientSecret,
	)
	router := handler.NewRouterWithAuth(svc, cfg.MaxUploadMB, store, authMgr, cfg.AuthRequired)

	srv := &http.Server{
		Addr:              ":" + cfg.Port,
		Handler:           router,
		ReadHeaderTimeout: 15 * time.Second,
		IdleTimeout:       120 * time.Second,
		MaxHeaderBytes:    1 << 20,
	}

	go func() {
		log.Printf("SVARA AI API listening on http://localhost:%s (ML: %s)", cfg.Port, cfg.MLServiceURL)
		if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			log.Fatalf("server error: %v", err)
		}
	}()

	stop := make(chan os.Signal, 1)
	signal.Notify(stop, syscall.SIGINT, syscall.SIGTERM)
	<-stop

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	_ = srv.Shutdown(ctx)
}
