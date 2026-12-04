package service

import (
	"bytes"
	"context"
	"encoding/csv"
	"errors"
	"fmt"
	"io"
	"math"
	"os"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/xuri/excelize/v2"

	"github.com/iltizamhasan3/svara-ai/services/api/internal/db"
	"github.com/iltizamhasan3/svara-ai/services/api/internal/mlclient"
	"github.com/iltizamhasan3/svara-ai/services/api/internal/parser"
)

type DemoPreset struct {
	Filename    string `json:"filename"`
	Label       string `json:"label"`
	Domain      string `json:"domain"`
	Description string `json:"description"`
	RowCount    int    `json:"row_count"`
}

type SessionDetail struct {
	Session *db.Session `json:"session"`
	Aspects []db.Aspect `json:"aspects"`
}

type ConfirmAspectPayload struct {
	ID          string   `json:"id"`
	Name        string   `json:"name"`
	Keywords    []string `json:"keywords"`
	SampleTexts []string `json:"sample_texts,omitempty"`
	IsManual    bool     `json:"is_manual"`
}

type DashboardFilter struct {
	AspectID  string
	Sentiment string
	Search    string
	DateFrom  string
	DateTo    string
}

type AspectBreakdown struct {
	AspectID      string   `json:"aspect_id"`
	Name          string   `json:"name"`
	Keywords      []string `json:"keywords"`
	Total         int      `json:"total"`
	Positive      int      `json:"positive"`
	Neutral       int      `json:"neutral"`
	Negative      int      `json:"negative"`
	PositivePct   float64  `json:"positive_pct"`
	NeutralPct    float64  `json:"neutral_pct"`
	NegativePct   float64  `json:"negative_pct"`
}

type NegativeIssue struct {
	AspectID   string  `json:"aspect_id"`
	AspectName string  `json:"aspect_name"`
	UnitID     string  `json:"unit_id"`
	Text       string  `json:"text"`
	Confidence float64 `json:"confidence"`
}

type TrendPoint struct {
	Period   string `json:"period"`
	Positive int    `json:"positive"`
	Neutral  int    `json:"neutral"`
	Negative int    `json:"negative"`
	Total    int    `json:"total"`
}

type DashboardResponse struct {
	Session          *db.Session         `json:"session"`
	TotalUnits       int                 `json:"total_units"`
	PositiveCount    int                 `json:"positive_count"`
	NeutralCount     int                 `json:"neutral_count"`
	NegativeCount    int                 `json:"negative_count"`
	PositivePct      float64             `json:"positive_pct"`
	NeutralPct       float64             `json:"neutral_pct"`
	NegativePct      float64             `json:"negative_pct"`
	AspectBreakdown  []AspectBreakdown   `json:"aspect_breakdown"`
	TopNegativeIssues []NegativeIssue    `json:"top_negative_issues"`
	Trends           []TrendPoint        `json:"trends"`
	Units            []db.UnitPrediction `json:"units"`
}

type ExecutiveSessionRow struct {
	SessionID   string  `json:"session_id"`
	Name        string  `json:"name"`
	CreatedAt   string  `json:"created_at"`
	TotalUnits  int     `json:"total_units"`
	PositivePct float64 `json:"positive_pct"`
	NeutralPct  float64 `json:"neutral_pct"`
	NegativePct float64 `json:"negative_pct"`
}

type ExecutiveSummary struct {
	TotalSessions     int                   `json:"total_sessions"`
	CompletedSessions int                   `json:"completed_sessions"`
	TotalFeedback     int                   `json:"total_feedback"`
	AvgNegativePct    float64               `json:"avg_negative_pct"`
	TopComplained     string                `json:"top_complained_aspect"`
	Sessions          []ExecutiveSessionRow `json:"sessions"`
}

type TestDatasetInfo struct {
	Filename    string `json:"filename"`
	Label       string `json:"label"`
	Domain      string `json:"domain"`
	Description string `json:"description"`
	RowCount    int    `json:"row_count"`
	Delimiter   string `json:"delimiter"`
	SizeBytes   int64  `json:"size_bytes"`
}

type ctxKey string

const userIDContextKey ctxKey = "svara_user_id"

// WithUserID attaches the authenticated user ID to a request context for multi-user session isolation.
func WithUserID(ctx context.Context, userID string) context.Context {
	return context.WithValue(ctx, userIDContextKey, strings.TrimSpace(userID))
}

// UserIDFromContext extracts the authenticated user ID from context (empty string when unscoped).
func UserIDFromContext(ctx context.Context) string {
	v, _ := ctx.Value(userIDContextKey).(string)
	return strings.TrimSpace(v)
}

func (s *AnalysisService) requireSessionOwnership(ctx context.Context, id string) (*db.Session, error) {
	sess, err := s.store.GetSession(ctx, id)
	if err != nil {
		return nil, err
	}
	if uid := UserIDFromContext(ctx); uid != "" && sess.UserID != uid {
		return nil, db.ErrNotFound
	}
	return sess, nil
}

type AnalysisService struct {
	store         *db.Store
	ml            mlclient.Client
	broker        *EventBroker
	demoDir       string
	testUploadDir string
	mlSem         chan struct{}
}

func NewAnalysisService(store *db.Store, ml mlclient.Client, broker *EventBroker, demoDir string) *AnalysisService {
	maxConc := 1
	if raw := strings.TrimSpace(os.Getenv("MAX_CONCURRENT_ML_JOBS")); raw != "" {
		if parsed, err := strconv.Atoi(raw); err == nil && parsed > 0 {
			maxConc = parsed
		}
	}
	return &AnalysisService{
		store:   store,
		ml:      ml,
		broker:  broker,
		demoDir: demoDir,
		mlSem:   make(chan struct{}, maxConc),
	}
}

func (s *AnalysisService) SetTestUploadDir(dir string) {
	s.testUploadDir = dir
}

func (s *AnalysisService) ListTestDatasets() ([]TestDatasetInfo, error) {
	if s.testUploadDir == "" {
		return []TestDatasetInfo{}, nil
	}
	entries, err := os.ReadDir(s.testUploadDir)
	if err != nil {
		if os.IsNotExist(err) {
			return []TestDatasetInfo{}, nil
		}
		return nil, err
	}

	meta := map[string]struct{ label, domain, desc, delim string }{
		"01_puskesmas_kesehatan_35rows.csv": {"Layanan Puskesmas", "Kesehatan Publik", "Poli umum, apotek, ruang tunggu, dan akses parkir", ","},
		"02_transportasi_umum_50rows.csv":   {"KRL & Bus Kota", "Transportasi Umum", "Ketepatan waktu, AC kabin, e-ticketing, dan petugas", ","},
		"03_kampus_akademik_65rows.csv":     {"SIAKAD & Fasilitas Kampus", "Pendidikan Tinggi", "Portal KRS, Wi-Fi lab, pengajaran dosen, dan kantin", ","},
		"04_bank_digital_fintech_80rows.csv": {"Aplikasi Bank Digital", "Fintech & Perbankan", "Transfer QRIS, login OTP, biaya admin, dan live chat CS", ","},
		"05_wisata_alam_45rows.csv":         {"Destinasi Wisata Alam", "Pariwisata Alam", "Pemandangan, tiket warung, toilet mushola, dan akses jalan", ","},
		"06_logistik_ekspedisi_95rows.csv":  {"Ekspedisi & Kurir Paket", "Logistik & Kurir", "Kecepatan kirim, kondisi paket, kurir, resi (delimiter titik koma)", ";"},
	}

	out := []TestDatasetInfo{}
	for _, entry := range entries {
		if entry.IsDir() || !strings.HasSuffix(strings.ToLower(entry.Name()), ".csv") {
			continue
		}
		fullPath := filepath.Join(s.testUploadDir, entry.Name())
		info, err := entry.Info()
		if err != nil {
			continue
		}
		f, err := os.Open(fullPath)
		if err != nil {
			continue
		}
		parsed, err := parser.ParseFile(entry.Name(), f)
		_ = f.Close()
		if err != nil {
			continue
		}
		m, ok := meta[entry.Name()]
		if !ok {
			m = struct{ label, domain, desc, delim string }{
				label: entry.Name(), domain: "Umum", desc: "Dataset uji CSV lokal", delim: ",",
			}
		}
		out = append(out, TestDatasetInfo{
			Filename:    entry.Name(),
			Label:       m.label,
			Domain:      m.domain,
			Description: m.desc,
			RowCount:    parsed.TotalRows,
			Delimiter:   m.delim,
			SizeBytes:   info.Size(),
		})
	}
	sort.Slice(out, func(i, j int) bool { return out[i].Filename < out[j].Filename })
	return out, nil
}

func (s *AnalysisService) ReadTestDatasetFile(filename string) ([]byte, error) {
	if s.testUploadDir == "" {
		return nil, os.ErrNotExist
	}
	clean := filepath.Base(filename)
	if clean != filename || !strings.HasSuffix(strings.ToLower(clean), ".csv") || strings.Contains(filename, "..") {
		return nil, errors.New("nama file dataset uji tidak valid")
	}
	return os.ReadFile(filepath.Join(s.testUploadDir, clean))
}

func (s *AnalysisService) Broker() *EventBroker {
	return s.broker
}

func (s *AnalysisService) MLHealth(ctx context.Context) (*mlclient.HealthResponse, error) {
	return s.ml.Health(ctx)
}

func (s *AnalysisService) ListDemoPresets() ([]DemoPreset, error) {
	entries, err := os.ReadDir(s.demoDir)
	if err != nil {
		if os.IsNotExist(err) {
			return []DemoPreset{}, nil
		}
		return nil, err
	}

	meta := map[string]struct{ label, domain, desc string }{
		"demo_igar_aplikasi.csv": {"Ulasan Aplikasi (IGAR)", "Aplikasi Mobile", "120 ulasan aplikasi Indonesia (sealed benchmark sample)"},
		"demo_hoasa_hotel.csv":   {"Ulasan Hotel (HoASA)", "Hotel & Pariwisata", "120 ulasan hotel berbahasa Indonesia (10 aspek layanan)"},
		"demo_restoran.csv":      {"Feedback Restoran", "Kuliner & Restoran", "60 ulasan restoran lengkap dengan kalimat kontras multi-aspek"},
		"demo_taman_kota.csv":    {"Keluhan Taman Kota", "Taman & Hiburan", "60 ulasan fasilitas umum, kebersihan, parkir, dan wahana"},
	}

	presets := []DemoPreset{}
	for _, entry := range entries {
		if entry.IsDir() || !strings.HasSuffix(strings.ToLower(entry.Name()), ".csv") {
			continue
		}
		path := filepath.Join(s.demoDir, entry.Name())
		f, err := os.Open(path)
		if err != nil {
			continue
		}
		ds, err := parser.ParseFile(entry.Name(), f)
		_ = f.Close()
		if err != nil {
			continue
		}
		m, ok := meta[entry.Name()]
		label := strings.TrimSuffix(entry.Name(), ".csv")
		domain := "Umum"
		desc := fmt.Sprintf("Dataset contoh (%d baris)", ds.TotalRows)
		if ok {
			label, domain, desc = m.label, m.domain, m.desc
		}
		presets = append(presets, DemoPreset{
			Filename:    entry.Name(),
			Label:       label,
			Domain:      domain,
			Description: desc,
			RowCount:    ds.TotalRows,
		})
	}
	sort.Slice(presets, func(i, j int) bool { return presets[i].Filename < presets[j].Filename })
	return presets, nil
}

func (s *AnalysisService) CreateSessionFromPreset(ctx context.Context, presetFilename, customName string) (*db.Session, error) {
	cleanName := filepath.Base(presetFilename)
	if cleanName == "." || cleanName == "" || strings.Contains(cleanName, "..") {
		return nil, errors.New("nama preset tidak valid")
	}
	fullPath := filepath.Join(s.demoDir, cleanName)
	f, err := os.Open(fullPath)
	if err != nil {
		return nil, fmt.Errorf("preset tidak ditemukan: %w", err)
	}
	defer f.Close()

	if strings.TrimSpace(customName) == "" {
		customName = strings.TrimSuffix(cleanName, filepath.Ext(cleanName))
	}
	return s.CreateSessionFromUpload(ctx, customName, cleanName, f, "", "")
}

func (s *AnalysisService) CreateSessionFromUpload(
	ctx context.Context,
	name string,
	filename string,
	r io.Reader,
	textCol string,
	dateCol string,
) (*db.Session, error) {
	ds, err := parser.ParseFile(filename, r)
	if err != nil {
		return nil, err
	}

	if strings.TrimSpace(name) == "" {
		name = strings.TrimSuffix(ds.Filename, filepath.Ext(ds.Filename))
	}
	if strings.TrimSpace(textCol) == "" {
		textCol = ds.SuggestedTextCol
	}
	if !containsString(ds.Headers, textCol) {
		return nil, fmt.Errorf("kolom teks %q tidak ditemukan dalam file", textCol)
	}
	if strings.TrimSpace(dateCol) == "" {
		dateCol = ds.SuggestedDateCol
	}
	if dateCol != "" && !containsString(ds.Headers, dateCol) {
		dateCol = ""
	}

	sessionID := uuid.NewString()
	feedbackRows, skipped := extractFeedbackRows(sessionID, ds.Rows, textCol, dateCol)
	if len(feedbackRows) == 0 {
		return nil, errors.New("kolom feedback yang dipilih tidak memiliki teks yang dapat dianalisis")
	}

	sess := &db.Session{
		ID:           sessionID,
		UserID:       UserIDFromContext(ctx),
		Name:         strings.TrimSpace(name),
		Filename:     ds.Filename,
		TextColumn:   textCol,
		DateColumn:   dateCol,
		Headers:      ds.Headers,
		Preview:      ds.Preview,
		TotalRows:    ds.TotalRows,
		ValidRows:    len(feedbackRows),
		SkippedRows:  skipped,
		Status:       "uploaded",
		Progress:     0,
		CurrentStage: "Menunggu deteksi aspek",
	}
	if err := s.store.CreateSession(ctx, sess); err != nil {
		return nil, err
	}
	if err := s.store.ReplaceFeedbackRows(ctx, sessionID, feedbackRows); err != nil {
		return nil, err
	}
	return sess, nil
}

func extractFeedbackRows(sessionID string, parsedRows []parser.Row, textCol, dateCol string) ([]db.FeedbackRow, int) {
	out := make([]db.FeedbackRow, 0, len(parsedRows))
	skipped := 0
	for _, r := range parsedRows {
		txt := strings.TrimSpace(r.Values[textCol])
		low := strings.ToLower(txt)
		if txt == "" || low == "na" || low == "n/a" || low == "nan" || low == "null" || low == "none" {
			skipped++
			continue
		}
		dt := ""
		if dateCol != "" {
			dt = strings.TrimSpace(r.Values[dateCol])
		}
		out = append(out, db.FeedbackRow{
			ID:              uuid.NewString(),
			SessionID:       sessionID,
			SourceRowNumber: r.SourceRowNumber,
			RawText:         txt,
			FeedbackDate:    dt,
		})
	}
	return out, skipped
}

func (s *AnalysisService) ListSessions(ctx context.Context) ([]db.Session, error) {
	return s.store.ListSessionsByUser(ctx, UserIDFromContext(ctx))
}

func (s *AnalysisService) GetSessionDetail(ctx context.Context, id string) (*SessionDetail, error) {
	sess, err := s.requireSessionOwnership(ctx, id)
	if err != nil {
		return nil, err
	}
	aspects, err := s.store.GetAspects(ctx, id)
	if err != nil {
		return nil, err
	}
	return &SessionDetail{Session: sess, Aspects: aspects}, nil
}

func (s *AnalysisService) UpdateSessionMeta(ctx context.Context, id, name, textCol, dateCol string) (*db.Session, error) {
	sess, err := s.requireSessionOwnership(ctx, id)
	if err != nil {
		return nil, err
	}
	if strings.TrimSpace(name) != "" {
		sess.Name = strings.TrimSpace(name)
	}
	if strings.TrimSpace(textCol) != "" && containsString(sess.Headers, textCol) {
		sess.TextColumn = textCol
	}
	if dateCol == "" || containsString(sess.Headers, dateCol) {
		sess.DateColumn = dateCol
	}
	if err := s.store.UpdateSessionMeta(ctx, id, sess.Name, sess.TextColumn, sess.DateColumn); err != nil {
		return nil, err
	}
	return s.store.GetSession(ctx, id)
}

func (s *AnalysisService) DeleteSession(ctx context.Context, id string) error {
	if _, err := s.requireSessionOwnership(ctx, id); err != nil {
		return err
	}
	return s.store.DeleteSession(ctx, id)
}

func (s *AnalysisService) emitProgress(ctx context.Context, sessionID, status string, progress int, stage, errMsg string, modelInfo map[string]any) {
	_ = s.store.UpdateSessionStatus(ctx, sessionID, status, progress, stage, errMsg, modelInfo)
	s.broker.Publish(ProgressEvent{
		SessionID:    sessionID,
		Status:       status,
		Progress:     progress,
		Stage:        stage,
		ErrorMessage: errMsg,
	})
}

func (s *AnalysisService) StartDiscoverAspects(ctx context.Context, sessionID string) error {
	if _, err := s.requireSessionOwnership(ctx, sessionID); err != nil {
		return err
	}
	s.emitProgress(ctx, sessionID, "discovering", 10, "Menyiapkan teks feedback", "", nil)

	go func() {
		bg := context.Background()
		select {
		case s.mlSem <- struct{}{}:
		default:
			s.emitProgress(bg, sessionID, "discovering", 12, "Menunggu antrean mesin AI", "", nil)
			s.mlSem <- struct{}{}
		}
		defer func() { <-s.mlSem }()

		rows, err := s.store.GetFeedbackRows(bg, sessionID)
		if err != nil {
			s.emitProgress(bg, sessionID, "failed", 10, "Gagal memuat data feedback", err.Error(), nil)
			return
		}
		if len(rows) == 0 {
			s.emitProgress(bg, sessionID, "failed", 10, "Tidak ada baris feedback valid", "dataset kosong", nil)
			return
		}

		s.emitProgress(bg, sessionID, "discovering", 35, "Segmentasi klausa dan ekstraksi aspek", "", nil)
		mlRows := make([]mlclient.FeedbackRowInput, 0, len(rows))
		rowIDByNum := make(map[int]string, len(rows))
		for _, r := range rows {
			mlRows = append(mlRows, mlclient.FeedbackRowInput{
				SourceRowNumber: r.SourceRowNumber,
				Text:            r.RawText,
			})
			rowIDByNum[r.SourceRowNumber] = r.ID
		}

		resp, err := s.ml.DiscoverAspects(bg, mlclient.DiscoverAspectsRequest{
			Rows:       mlRows,
			MinAspects: 3,
			MaxAspects: 8,
		})
		if err != nil {
			s.emitProgress(bg, sessionID, "failed", 35, "Gagal menjalankan deteksi aspek", err.Error(), nil)
			return
		}

		s.emitProgress(bg, sessionID, "discovering", 80, "Menyimpan unit klausa dan kandidat aspek", "", nil)
		units := make([]db.AnalysisUnit, 0, len(resp.Units))
		for _, u := range resp.Units {
			units = append(units, db.AnalysisUnit{
				ID:              sessionID + ":" + u.UnitID,
				SessionID:       sessionID,
				RowID:           rowIDByNum[u.SourceRowNumber],
				SourceRowNumber: u.SourceRowNumber,
				UnitIndex:       u.UnitIndex,
				Text:            u.Text,
				NormalizedText:  u.NormalizedText,
			})
		}
		if err := s.store.ReplaceAnalysisUnits(bg, sessionID, units); err != nil {
			s.emitProgress(bg, sessionID, "failed", 80, "Gagal menyimpan unit analisis", err.Error(), nil)
			return
		}

		aspects := make([]db.Aspect, 0, len(resp.CandidateAspects))
		for _, c := range resp.CandidateAspects {
			aspects = append(aspects, db.Aspect{
				ID:          uuid.NewString(),
				SessionID:   sessionID,
				Name:        c.Name,
				Keywords:    c.Keywords,
				SampleTexts: c.SampleTexts,
				UnitCount:   c.UnitCount,
				Status:      "candidate",
				IsManual:    false,
			})
		}
		if err := s.store.ReplaceAspects(bg, sessionID, aspects); err != nil {
			s.emitProgress(bg, sessionID, "failed", 85, "Gagal menyimpan kandidat aspek", err.Error(), nil)
			return
		}

		s.emitProgress(bg, sessionID, "review_aspects", 50, "Menunggu review aspek oleh pengguna", "", nil)
	}()

	return nil
}

func (s *AnalysisService) SaveConfirmedAspects(ctx context.Context, sessionID string, incoming []ConfirmAspectPayload) ([]db.Aspect, error) {
	if _, err := s.requireSessionOwnership(ctx, sessionID); err != nil {
		return nil, err
	}
	if len(incoming) == 0 {
		return nil, errors.New("minimal satu aspek harus dipilih sebelum analisis sentimen")
	}

	existing, _ := s.store.GetAspects(ctx, sessionID)
	existingByID := make(map[string]db.Aspect, len(existing))
	for _, a := range existing {
		existingByID[a.ID] = a
	}

	confirmed := make([]db.Aspect, 0, len(incoming))
	for _, item := range incoming {
		name := strings.TrimSpace(item.Name)
		if name == "" {
			continue
		}
		id := strings.TrimSpace(item.ID)
		if id == "" {
			id = uuid.NewString()
		}
		prev := existingByID[id]
		kws := cleanStringSlice(item.Keywords)
		if len(kws) == 0 {
			kws = prev.Keywords
		}
		samples := cleanStringSlice(item.SampleTexts)
		if len(samples) == 0 {
			samples = prev.SampleTexts
		}
		confirmed = append(confirmed, db.Aspect{
			ID:          id,
			SessionID:   sessionID,
			Name:        name,
			Keywords:    kws,
			SampleTexts: samples,
			UnitCount:   prev.UnitCount,
			Status:      "confirmed",
			IsManual:    item.IsManual || prev.ID == "",
		})
	}
	if len(confirmed) == 0 {
		return nil, errors.New("nama aspek tidak boleh kosong")
	}

	if err := s.store.ReplaceAspects(ctx, sessionID, confirmed); err != nil {
		return nil, err
	}
	return confirmed, nil
}

func (s *AnalysisService) StartAnalyzeSentiment(ctx context.Context, sessionID string) error {
	if _, err := s.requireSessionOwnership(ctx, sessionID); err != nil {
		return err
	}
	aspects, err := s.store.GetAspects(ctx, sessionID)
	if err != nil {
		return err
	}
	if len(aspects) == 0 {
		return errors.New("belum ada aspek terkonfirmasi untuk dianalisis")
	}

	s.emitProgress(ctx, sessionID, "analyzing", 55, "Memulai pemetaan aspek dan analisis sentimen IndoBERT", "", nil)

	go func() {
		bg := context.Background()
		select {
		case s.mlSem <- struct{}{}:
		default:
			s.emitProgress(bg, sessionID, "analyzing", 57, "Menunggu antrean mesin AI", "", nil)
			s.mlSem <- struct{}{}
		}
		defer func() { <-s.mlSem }()

		units, err := s.store.GetAnalysisUnits(bg, sessionID)
		if err != nil || len(units) == 0 {
			msg := "unit klausa belum tersedia"
			if err != nil {
				msg = err.Error()
			}
			s.emitProgress(bg, sessionID, "failed", 55, "Gagal memuat unit analisis", msg, nil)
			return
		}
		rows, _ := s.store.GetFeedbackRows(bg, sessionID)
		dateByRowNum := make(map[int]string, len(rows))
		for _, r := range rows {
			dateByRowNum[r.SourceRowNumber] = r.FeedbackDate
		}

		mlUnits := make([]mlclient.UnitInput, 0, len(units))
		for _, u := range units {
			mlUnits = append(mlUnits, mlclient.UnitInput{
				UnitID:          u.ID,
				SourceRowNumber: u.SourceRowNumber,
				UnitIndex:       u.UnitIndex,
				Text:            u.Text,
			})
		}
		mlAspects := make([]mlclient.ConfirmedAspectInput, 0, len(aspects))
		for _, a := range aspects {
			if a.Status == "excluded" {
				continue
			}
			mlAspects = append(mlAspects, mlclient.ConfirmedAspectInput{
				ID:          a.ID,
				Name:        a.Name,
				Keywords:    a.Keywords,
				SampleTexts: a.SampleTexts,
			})
		}

		s.emitProgress(bg, sessionID, "analyzing", 75, "Menjalankan inferensi ensemble IndoBERT ONNX", "", nil)
		resp, err := s.ml.AnalyzeSentiment(bg, mlclient.AnalyzeSentimentRequest{
			Units:               mlUnits,
			Aspects:             mlAspects,
			SimilarityThreshold: 0.22,
		})
		if err != nil {
			s.emitProgress(bg, sessionID, "failed", 75, "Gagal menjalankan analisis sentimen", err.Error(), nil)
			return
		}

		s.emitProgress(bg, sessionID, "analyzing", 92, "Menyimpan hasil prediksi dan menyusun dashboard", "", nil)
		preds := make([]db.UnitPrediction, 0, len(resp.Predictions))
		for _, p := range resp.Predictions {
			preds = append(preds, db.UnitPrediction{
				ID:               uuid.NewString(),
				SessionID:        sessionID,
				UnitID:           p.UnitID,
				SourceRowNumber:  p.SourceRowNumber,
				UnitIndex:        p.UnitIndex,
				Text:             p.Text,
				FeedbackDate:     dateByRowNum[p.SourceRowNumber],
				AspectID:         p.AspectID,
				AspectName:       p.AspectName,
				AspectSimilarity: p.AspectSimilarity,
				Sentiment:        p.Sentiment,
				Confidence:       p.Confidence,
				ProbPositive:     p.Probabilities["positive"],
				ProbNeutral:      p.Probabilities["neutral"],
				ProbNegative:     p.Probabilities["negative"],
			})
		}
		if err := s.store.ReplaceUnitPredictions(bg, sessionID, preds); err != nil {
			s.emitProgress(bg, sessionID, "failed", 92, "Gagal menyimpan prediksi", err.Error(), nil)
			return
		}

		s.emitProgress(bg, sessionID, "completed", 100, "Analisis selesai", "", resp.ModelInfo)
	}()

	return nil
}

func (s *AnalysisService) GetDashboard(ctx context.Context, sessionID string, filter DashboardFilter) (*DashboardResponse, error) {
	sess, err := s.requireSessionOwnership(ctx, sessionID)
	if err != nil {
		return nil, err
	}
	allPreds, err := s.store.GetUnitPredictions(ctx, sessionID)
	if err != nil {
		return nil, err
	}
	aspects, _ := s.store.GetAspects(ctx, sessionID)
	kwByAspectID := make(map[string][]string, len(aspects))
	for _, a := range aspects {
		kwByAspectID[a.ID] = a.Keywords
	}

	filtered := make([]db.UnitPrediction, 0, len(allPreds))
	searchLower := strings.ToLower(strings.TrimSpace(filter.Search))
	for _, p := range allPreds {
		if filter.AspectID != "" && p.AspectID != filter.AspectID {
			continue
		}
		if filter.Sentiment != "" && !strings.EqualFold(p.Sentiment, filter.Sentiment) {
			continue
		}
		if searchLower != "" && !strings.Contains(strings.ToLower(p.Text), searchLower) {
			continue
		}
		if filter.DateFrom != "" && p.FeedbackDate != "" && p.FeedbackDate < filter.DateFrom {
			continue
		}
		if filter.DateTo != "" && p.FeedbackDate != "" && p.FeedbackDate > filter.DateTo {
			continue
		}
		filtered = append(filtered, p)
	}

	var pos, neu, neg int
	aspectMap := make(map[string]*AspectBreakdown)
	trendMap := make(map[string]*TrendPoint)
	negatives := []NegativeIssue{}

	for _, p := range filtered {
		switch p.Sentiment {
		case "positive":
			pos++
		case "neutral":
			neu++
		case "negative":
			neg++
			negatives = append(negatives, NegativeIssue{
				AspectID:   p.AspectID,
				AspectName: p.AspectName,
				UnitID:     p.UnitID,
				Text:       p.Text,
				Confidence: p.Confidence,
			})
		}

		ab, ok := aspectMap[p.AspectID]
		if !ok {
			ab = &AspectBreakdown{
				AspectID: p.AspectID,
				Name:     p.AspectName,
				Keywords: kwByAspectID[p.AspectID],
			}
			if ab.Keywords == nil {
				ab.Keywords = []string{}
			}
			aspectMap[p.AspectID] = ab
		}
		ab.Total++
		switch p.Sentiment {
		case "positive":
			ab.Positive++
		case "neutral":
			ab.Neutral++
		case "negative":
			ab.Negative++
		}

		if p.FeedbackDate != "" {
			period := extractPeriod(p.FeedbackDate)
			tp, ok := trendMap[period]
			if !ok {
				tp = &TrendPoint{Period: period}
				trendMap[period] = tp
			}
			tp.Total++
			switch p.Sentiment {
			case "positive":
				tp.Positive++
			case "neutral":
				tp.Neutral++
			case "negative":
				tp.Negative++
			}
		}
	}

	total := len(filtered)
	breakdown := make([]AspectBreakdown, 0, len(aspectMap))
	for _, ab := range aspectMap {
		ab.PositivePct = pct(ab.Positive, ab.Total)
		ab.NeutralPct = pct(ab.Neutral, ab.Total)
		ab.NegativePct = pct(ab.Negative, ab.Total)
		breakdown = append(breakdown, *ab)
	}
	sort.Slice(breakdown, func(i, j int) bool {
		if breakdown[i].Total != breakdown[j].Total {
			return breakdown[i].Total > breakdown[j].Total
		}
		return breakdown[i].Name < breakdown[j].Name
	})

	sort.Slice(negatives, func(i, j int) bool { return negatives[i].Confidence > negatives[j].Confidence })
	if len(negatives) > 10 {
		negatives = negatives[:10]
	}

	trends := make([]TrendPoint, 0, len(trendMap))
	for _, tp := range trendMap {
		trends = append(trends, *tp)
	}
	sort.Slice(trends, func(i, j int) bool { return trends[i].Period < trends[j].Period })

	return &DashboardResponse{
		Session:           sess,
		TotalUnits:        total,
		PositiveCount:     pos,
		NeutralCount:      neu,
		NegativeCount:     neg,
		PositivePct:       pct(pos, total),
		NeutralPct:        pct(neu, total),
		NegativePct:       pct(neg, total),
		AspectBreakdown:   breakdown,
		TopNegativeIssues: negatives,
		Trends:            trends,
		Units:             filtered,
	}, nil
}

func (s *AnalysisService) GetExecutiveSummary(ctx context.Context) (*ExecutiveSummary, error) {
	sessions, err := s.store.ListSessionsByUser(ctx, UserIDFromContext(ctx))
	if err != nil {
		return nil, err
	}

	summary := &ExecutiveSummary{
		TotalSessions: len(sessions),
		Sessions:      []ExecutiveSessionRow{},
	}
	aspectNegCounts := make(map[string]int)
	var sumNegPct float64

	for _, sess := range sessions {
		summary.TotalFeedback += sess.ValidRows
		if sess.Status != "completed" {
			continue
		}
		summary.CompletedSessions++
		preds, err := s.store.GetUnitPredictions(ctx, sess.ID)
		if err != nil || len(preds) == 0 {
			continue
		}
		var pos, neu, neg int
		for _, p := range preds {
			switch p.Sentiment {
			case "positive":
				pos++
			case "neutral":
				neu++
			case "negative":
				neg++
				aspectNegCounts[p.AspectName]++
			}
		}
		negPct := pct(neg, len(preds))
		sumNegPct += negPct
		summary.Sessions = append(summary.Sessions, ExecutiveSessionRow{
			SessionID:   sess.ID,
			Name:        sess.Name,
			CreatedAt:   sess.CreatedAt,
			TotalUnits:  len(preds),
			PositivePct: pct(pos, len(preds)),
			NeutralPct:  pct(neu, len(preds)),
			NegativePct: negPct,
		})
	}

	if summary.CompletedSessions > 0 {
		summary.AvgNegativePct = round1(sumNegPct / float64(summary.CompletedSessions))
	}
	bestAspect := "-"
	bestCount := 0
	for name, count := range aspectNegCounts {
		if count > bestCount {
			bestCount = count
			bestAspect = name
		}
	}
	summary.TopComplained = bestAspect
	return summary, nil
}

// escapeCSVFormula mitigates spreadsheet formula injection (DDE/CSV injection).
func escapeCSVFormula(val string) string {
	if val == "" {
		return val
	}
	switch val[0] {
	case '=', '+', '-', '@', '\t', '\r':
		return "'" + val
	default:
		return val
	}
}

func (s *AnalysisService) ExportCSV(ctx context.Context, sessionID string) ([]byte, string, error) {
	sess, err := s.requireSessionOwnership(ctx, sessionID)
	if err != nil {
		return nil, "", err
	}
	preds, err := s.store.GetUnitPredictions(ctx, sessionID)
	if err != nil {
		return nil, "", err
	}

	var buf bytes.Buffer
	// UTF-8 BOM for clean display in Microsoft Excel.
	buf.Write([]byte{0xEF, 0xBB, 0xBF})
	w := csv.NewWriter(&buf)
	_ = w.Write([]string{
		"source_row_number", "unit_index", "tanggal", "teks_klausa",
		"aspek", "kemiripan_aspek", "sentimen", "confidence",
		"prob_positif", "prob_netral", "prob_negatif",
	})
	for _, p := range preds {
		_ = w.Write([]string{
			fmt.Sprintf("%d", p.SourceRowNumber),
			fmt.Sprintf("%d", p.UnitIndex),
			escapeCSVFormula(p.FeedbackDate),
			escapeCSVFormula(p.Text),
			escapeCSVFormula(p.AspectName),
			fmt.Sprintf("%.4f", p.AspectSimilarity),
			p.Sentiment,
			fmt.Sprintf("%.4f", p.Confidence),
			fmt.Sprintf("%.4f", p.ProbPositive),
			fmt.Sprintf("%.4f", p.ProbNeutral),
			fmt.Sprintf("%.4f", p.ProbNegative),
		})
	}
	w.Flush()
	safeName := sanitizeFilename(sess.Name)
	return buf.Bytes(), fmt.Sprintf("svara_%s.csv", safeName), w.Error()
}

func (s *AnalysisService) ExportXLSX(ctx context.Context, sessionID string) ([]byte, string, error) {
	dash, err := s.GetDashboard(ctx, sessionID, DashboardFilter{})
	if err != nil {
		return nil, "", err
	}

	f := excelize.NewFile()
	defer f.Close()

	// Sheet 1: Ringkasan
	summarySheet := "Ringkasan"
	f.SetSheetName("Sheet1", summarySheet)
	_ = f.SetSheetRow(summarySheet, "A1", &[]any{"Nama Analisis", dash.Session.Name})
	_ = f.SetSheetRow(summarySheet, "A2", &[]any{"File Sumber", dash.Session.Filename})
	_ = f.SetSheetRow(summarySheet, "A3", &[]any{"Total Baris Valid", dash.Session.ValidRows})
	_ = f.SetSheetRow(summarySheet, "A4", &[]any{"Total Klausa Dianalisis", dash.TotalUnits})
	_ = f.SetSheetRow(summarySheet, "A5", &[]any{"Positif (%)", dash.PositivePct})
	_ = f.SetSheetRow(summarySheet, "A6", &[]any{"Netral (%)", dash.NeutralPct})
	_ = f.SetSheetRow(summarySheet, "A7", &[]any{"Negatif (%)", dash.NegativePct})

	_ = f.SetSheetRow(summarySheet, "A9", &[]any{"Aspek", "Total", "Positif", "Netral", "Negatif", "Negatif (%)"})
	for i, ab := range dash.AspectBreakdown {
		cell := fmt.Sprintf("A%d", 10+i)
		_ = f.SetSheetRow(summarySheet, cell, &[]any{ab.Name, ab.Total, ab.Positive, ab.Neutral, ab.Negative, ab.NegativePct})
	}

	// Sheet 2: Hasil Analisis
	detailSheet := "Hasil Analisis"
	_, _ = f.NewSheet(detailSheet)
	_ = f.SetSheetRow(detailSheet, "A1", &[]any{
		"Baris Sumber", "Unit", "Tanggal", "Teks Klausa",
		"Aspek", "Kemiripan", "Sentimen", "Confidence",
		"Prob Positif", "Prob Netral", "Prob Negatif",
	})
	for i, p := range dash.Units {
		cell := fmt.Sprintf("A%d", 2+i)
		_ = f.SetSheetRow(detailSheet, cell, &[]any{
			p.SourceRowNumber, p.UnitIndex, p.FeedbackDate, p.Text,
			p.AspectName, p.AspectSimilarity, p.Sentiment, p.Confidence,
			p.ProbPositive, p.ProbNeutral, p.ProbNegative,
		})
	}

	var buf bytes.Buffer
	if err := f.Write(&buf); err != nil {
		return nil, "", err
	}
	safeName := sanitizeFilename(dash.Session.Name)
	return buf.Bytes(), fmt.Sprintf("svara_%s.xlsx", safeName), nil
}

func pct(part, total int) float64 {
	if total == 0 {
		return 0
	}
	return round1((float64(part) / float64(total)) * 100.0)
}

func round1(v float64) float64 {
	return math.Round(v*10) / 10
}

func containsString(list []string, target string) bool {
	for _, item := range list {
		if item == target {
			return true
		}
	}
	return false
}

func cleanStringSlice(items []string) []string {
	out := make([]string, 0, len(items))
	seen := make(map[string]struct{}, len(items))
	for _, it := range items {
		t := strings.TrimSpace(it)
		if t == "" {
			continue
		}
		k := strings.ToLower(t)
		if _, ok := seen[k]; ok {
			continue
		}
		seen[k] = struct{}{}
		out = append(out, t)
	}
	return out
}

func extractPeriod(rawDate string) string {
	s := strings.TrimSpace(rawDate)
	if len(s) >= 7 {
		if _, err := time.Parse("2006-01-02", s[:min(10, len(s))]); err == nil {
			return s[:7]
		}
	}
	if len(s) >= 10 {
		return s[:10]
	}
	return s
}

func sanitizeFilename(name string) string {
	var b strings.Builder
	for _, r := range strings.ToLower(strings.TrimSpace(name)) {
		if (r >= 'a' && r <= 'z') || (r >= '0' && r <= '9') {
			b.WriteRune(r)
		} else if r == ' ' || r == '-' || r == '_' {
			b.WriteRune('_')
		}
	}
	if b.Len() == 0 {
		return "hasil"
	}
	return b.String()
}
