package handler

import (
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"os"
	"strings"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"

	"github.com/iltizamhasan3/svara-ai/services/api/internal/auth"
	"github.com/iltizamhasan3/svara-ai/services/api/internal/db"
	"github.com/iltizamhasan3/svara-ai/services/api/internal/service"
	"github.com/iltizamhasan3/svara-ai/services/api/internal/web"
)

type Server struct {
	svc          *service.AnalysisService
	store        *db.Store
	authMgr      *auth.Manager
	authRequired bool
	maxUploadMB  int64
}

func NewRouter(svc *service.AnalysisService, maxUploadMB int64) http.Handler {
	return NewRouterWithAuth(svc, maxUploadMB, nil, nil, false)
}

func NewRouterWithAuth(
	svc *service.AnalysisService,
	maxUploadMB int64,
	store *db.Store,
	authMgr *auth.Manager,
	authRequired bool,
) http.Handler {
	if maxUploadMB <= 0 {
		maxUploadMB = 25
	}
	s := &Server{
		svc:          svc,
		store:        store,
		authMgr:      authMgr,
		authRequired: authRequired,
		maxUploadMB:  maxUploadMB,
	}

	r := chi.NewRouter()
	r.Use(middleware.Recoverer)
	r.Use(securityHeadersMiddleware)
	r.Use(corsMiddleware)

	sensitiveLimiter := newIPRateLimiter(20, 8)

	r.Route("/api/v1", func(api chi.Router) {
		api.Get("/health", s.handleHealth)
		api.Get("/demo-presets", s.handleDemoPresets)
		api.Get("/test-datasets", s.handleListTestDatasets)
		api.Get("/test-datasets/{filename}", s.handleDownloadTestDataset)
		api.With(s.authContextMiddleware, s.requireAuth).Get("/executive", s.handleExecutive)

		api.Route("/auth", func(ar chi.Router) {
			ar.With(s.authContextMiddleware).Get("/me", s.handleAuthMe)
			ar.With(sensitiveLimiter.middleware).Get("/{provider}", s.handleOAuthStart)
			ar.With(sensitiveLimiter.middleware).Get("/callback/{provider}", s.handleOAuthCallback)
			ar.Post("/logout", s.handleAuthLogout)
		})

		api.Route("/sessions", func(sr chi.Router) {
			sr.Use(s.authContextMiddleware)
			sr.Use(s.requireAuth)
			sr.Get("/", s.handleListSessions)
			sr.With(sensitiveLimiter.middleware).Post("/", s.handleCreateSession)
			sr.Get("/{id}", s.handleGetSession)
			sr.Patch("/{id}", s.handleUpdateSession)
			sr.Delete("/{id}", s.handleDeleteSession)

			sr.With(sensitiveLimiter.middleware).Post("/{id}/discover-aspects", s.handleDiscoverAspects)
			sr.Put("/{id}/aspects", s.handleSaveAspects)
			sr.With(sensitiveLimiter.middleware).Post("/{id}/analyze", s.handleAnalyzeSentiment)
			sr.Get("/{id}/events", s.handleSSE)
			sr.Get("/{id}/dashboard", s.handleDashboard)
			sr.Get("/{id}/export", s.handleExport)
		})
	})

	// Embedded SPA frontend fallback
	r.Handle("/*", web.SPAHandler())
	return r
}

// isOriginAllowed only allows explicit origins from ALLOWED_ORIGINS.
// Empty or wildcard "*" is rejected to prevent credentialed cross-origin data theft.
func isOriginAllowed(origin string, allowedRaw string) bool {
	trimmed := strings.TrimSpace(allowedRaw)
	if trimmed == "" || trimmed == "*" {
		return false
	}
	for _, part := range strings.Split(trimmed, ",") {
		candidate := strings.TrimSpace(part)
		if candidate != "" && candidate != "*" && strings.EqualFold(candidate, origin) {
			return true
		}
	}
	return false
}

func corsMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		origin := r.Header.Get("Origin")
		if origin != "" && isOriginAllowed(origin, os.Getenv("ALLOWED_ORIGINS")) {
			w.Header().Set("Access-Control-Allow-Origin", origin)
			w.Header().Set("Access-Control-Allow-Credentials", "true")
			w.Header().Set("Vary", "Origin")
			w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
			w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")
		}
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func writeJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(payload)
}

func writeError(w http.ResponseWriter, status int, msg string) {
	writeJSON(w, status, map[string]string{"error": msg})
}

func (s *Server) handleHealth(w http.ResponseWriter, r *http.Request) {
	mlHealth, err := s.svc.MLHealth(r.Context())
	resp := map[string]any{
		"status":    "ok",
		"ml_ready":  err == nil && mlHealth != nil && mlHealth.ModelsLoaded,
		"ml_detail": mlHealth,
	}
	if err != nil {
		resp["ml_status"] = "unavailable"
	}
	writeJSON(w, http.StatusOK, resp)
}

func (s *Server) handleDemoPresets(w http.ResponseWriter, _ *http.Request) {
	presets, err := s.svc.ListDemoPresets()
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"presets": presets})
}

func (s *Server) handleListTestDatasets(w http.ResponseWriter, _ *http.Request) {
	datasets, err := s.svc.ListTestDatasets()
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"datasets": datasets})
}

func (s *Server) handleDownloadTestDataset(w http.ResponseWriter, r *http.Request) {
	filename := chi.URLParam(r, "filename")
	data, err := s.svc.ReadTestDatasetFile(filename)
	if err != nil {
		if strings.Contains(err.Error(), "tidak valid") {
			writeError(w, http.StatusBadRequest, err.Error())
			return
		}
		writeError(w, http.StatusNotFound, "dataset uji tidak ditemukan")
		return
	}
	w.Header().Set("Content-Type", "text/csv; charset=utf-8")
	w.Header().Set("Content-Disposition", fmt.Sprintf(`attachment; filename="%s"`, safeHeaderFilename(filename)))
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(data)
}

func (s *Server) handleListSessions(w http.ResponseWriter, r *http.Request) {
	sessions, err := s.svc.ListSessions(r.Context())
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	totalFeedback := 0
	running := 0
	for _, sess := range sessions {
		totalFeedback += sess.ValidRows
		if sess.Status == "discovering" || sess.Status == "analyzing" || sess.Status == "review_aspects" {
			running++
		}
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"sessions":       sessions,
		"total_sessions": len(sessions),
		"total_feedback": totalFeedback,
		"active_count":   running,
	})
}

func (s *Server) handleCreateSession(w http.ResponseWriter, r *http.Request) {
	ct := strings.ToLower(r.Header.Get("Content-Type"))
	if strings.HasPrefix(ct, "application/json") {
		r.Body = http.MaxBytesReader(w, r.Body, 2<<20)
		var body struct {
			Preset string `json:"preset"`
			Name   string `json:"name"`
		}
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
			writeError(w, http.StatusBadRequest, "payload JSON tidak valid")
			return
		}
		if strings.TrimSpace(body.Preset) == "" {
			writeError(w, http.StatusBadRequest, "nama preset wajib diisi")
			return
		}
		sess, err := s.svc.CreateSessionFromPreset(r.Context(), body.Preset, body.Name)
		if err != nil {
			writeError(w, http.StatusBadRequest, err.Error())
			return
		}
		writeJSON(w, http.StatusCreated, sess)
		return
	}

	r.Body = http.MaxBytesReader(w, r.Body, (s.maxUploadMB<<20)+(1<<20))
	if err := r.ParseMultipartForm(s.maxUploadMB << 20); err != nil {
		writeError(w, http.StatusBadRequest, "gagal memproses unggahan file atau ukuran file melebihi batas")
		return
	}
	file, header, err := r.FormFile("file")
	if err != nil {
		writeError(w, http.StatusBadRequest, "field 'file' wajib disertakan")
		return
	}
	defer file.Close()

	name := r.FormValue("name")
	textCol := r.FormValue("text_column")
	dateCol := r.FormValue("date_column")
	sess, err := s.svc.CreateSessionFromUpload(r.Context(), name, header.Filename, file, textCol, dateCol)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	writeJSON(w, http.StatusCreated, sess)
}

func (s *Server) handleGetSession(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	detail, err := s.svc.GetSessionDetail(r.Context(), id)
	if err != nil {
		if errors.Is(err, db.ErrNotFound) {
			writeError(w, http.StatusNotFound, "sesi analisis tidak ditemukan")
			return
		}
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, detail)
}

func (s *Server) handleUpdateSession(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, 1<<20)
	id := chi.URLParam(r, "id")
	var body struct {
		Name       string `json:"name"`
		TextColumn string `json:"text_column"`
		DateColumn string `json:"date_column"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, "payload JSON tidak valid")
		return
	}
	sess, err := s.svc.UpdateSessionMeta(r.Context(), id, body.Name, body.TextColumn, body.DateColumn)
	if err != nil {
		if errors.Is(err, db.ErrNotFound) {
			writeError(w, http.StatusNotFound, "sesi analisis tidak ditemukan")
			return
		}
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, sess)
}

func (s *Server) handleDeleteSession(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	if err := s.svc.DeleteSession(r.Context(), id); err != nil {
		if errors.Is(err, db.ErrNotFound) {
			writeError(w, http.StatusNotFound, "sesi analisis tidak ditemukan")
			return
		}
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) handleDiscoverAspects(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	if err := s.svc.StartDiscoverAspects(r.Context(), id); err != nil {
		if errors.Is(err, db.ErrNotFound) {
			writeError(w, http.StatusNotFound, "sesi analisis tidak ditemukan")
			return
		}
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	writeJSON(w, http.StatusAccepted, map[string]string{"status": "discovering", "session_id": id})
}

func (s *Server) handleSaveAspects(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, 2<<20)
	id := chi.URLParam(r, "id")
	var body struct {
		Aspects []service.ConfirmAspectPayload `json:"aspects"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, "payload aspek tidak valid")
		return
	}
	saved, err := s.svc.SaveConfirmedAspects(r.Context(), id, body.Aspects)
	if err != nil {
		if errors.Is(err, db.ErrNotFound) {
			writeError(w, http.StatusNotFound, "sesi analisis tidak ditemukan")
			return
		}
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"aspects": saved})
}

func (s *Server) handleAnalyzeSentiment(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	if err := s.svc.StartAnalyzeSentiment(r.Context(), id); err != nil {
		if errors.Is(err, db.ErrNotFound) {
			writeError(w, http.StatusNotFound, "sesi analisis tidak ditemukan")
			return
		}
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	writeJSON(w, http.StatusAccepted, map[string]string{"status": "analyzing", "session_id": id})
}

func (s *Server) handleSSE(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	detail, err := s.svc.GetSessionDetail(r.Context(), id)
	if err != nil {
		writeError(w, http.StatusNotFound, "sesi analisis tidak ditemukan")
		return
	}

	flusher, ok := w.(http.Flusher)
	if !ok {
		writeError(w, http.StatusInternalServerError, "streaming SSE tidak didukung")
		return
	}

	w.Header().Set("Content-Type", "text/event-stream")
	w.Header().Set("Cache-Control", "no-cache")
	w.Header().Set("Connection", "keep-alive")

	ch, unsub := s.svc.Broker().Subscribe(id)
	defer unsub()

	sendEvent := func(evt service.ProgressEvent) {
		raw, _ := json.Marshal(evt)
		_, _ = fmt.Fprintf(w, "data: %s\n\n", raw)
		flusher.Flush()
	}

	// Immediately emit current state snapshot.
	sendEvent(service.ProgressEvent{
		SessionID:    detail.Session.ID,
		Status:       detail.Session.Status,
		Progress:     detail.Session.Progress,
		Stage:        detail.Session.CurrentStage,
		ErrorMessage: detail.Session.ErrorMessage,
	})

	if detail.Session.Status == "completed" || detail.Session.Status == "failed" {
		return
	}

	for {
		select {
		case <-r.Context().Done():
			return
		case evt := <-ch:
			sendEvent(evt)
			if evt.Status == "review_aspects" || evt.Status == "completed" || evt.Status == "failed" {
				return
			}
		}
	}
}

func (s *Server) handleDashboard(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	q := r.URL.Query()
	dash, err := s.svc.GetDashboard(r.Context(), id, service.DashboardFilter{
		AspectID:  q.Get("aspect_id"),
		Sentiment: q.Get("sentiment"),
		Search:    q.Get("search"),
		DateFrom:  q.Get("date_from"),
		DateTo:    q.Get("date_to"),
	})
	if err != nil {
		if errors.Is(err, db.ErrNotFound) {
			writeError(w, http.StatusNotFound, "sesi analisis tidak ditemukan")
			return
		}
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, dash)
}

func (s *Server) handleExecutive(w http.ResponseWriter, r *http.Request) {
	summary, err := s.svc.GetExecutiveSummary(r.Context())
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, summary)
}

func (s *Server) handleExport(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	format := strings.ToLower(strings.TrimSpace(r.URL.Query().Get("format")))
	if format == "" {
		format = "csv"
	}

	switch format {
	case "csv":
		data, filename, err := s.svc.ExportCSV(r.Context(), id)
		if err != nil {
			if errors.Is(err, db.ErrNotFound) {
				writeError(w, http.StatusNotFound, "sesi analisis tidak ditemukan")
				return
			}
			writeError(w, http.StatusInternalServerError, err.Error())
			return
		}
		w.Header().Set("Content-Type", "text/csv; charset=utf-8")
		w.Header().Set("Content-Disposition", fmt.Sprintf(`attachment; filename="%s"`, safeHeaderFilename(filename)))
		_, _ = w.Write(data)
	case "xlsx":
		data, filename, err := s.svc.ExportXLSX(r.Context(), id)
		if err != nil {
			if errors.Is(err, db.ErrNotFound) {
				writeError(w, http.StatusNotFound, "sesi analisis tidak ditemukan")
				return
			}
			writeError(w, http.StatusInternalServerError, err.Error())
			return
		}
		w.Header().Set("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
		w.Header().Set("Content-Disposition", fmt.Sprintf(`attachment; filename="%s"`, safeHeaderFilename(filename)))
		_, _ = w.Write(data)
	default:
		writeError(w, http.StatusBadRequest, "format ekspor harus 'csv' atau 'xlsx'")
	}
}
