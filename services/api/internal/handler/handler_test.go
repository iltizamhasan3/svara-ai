package handler

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"io"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/xuri/excelize/v2"

	"github.com/iltizamhasan3/svara-ai/services/api/internal/db"
	"github.com/iltizamhasan3/svara-ai/services/api/internal/mlclient"
	"github.com/iltizamhasan3/svara-ai/services/api/internal/service"
)

type mockMLClient struct{}

func (m *mockMLClient) Health(_ context.Context) (*mlclient.HealthResponse, error) {
	return &mlclient.HealthResponse{
		Status:          "ok",
		ModelsLoaded:    true,
		EmbeddingModel:  "paraphrase-multilingual-MiniLM-L12-v2",
		SentimentMode:   "ensemble",
		SentimentModels: []string{"indobert", "indobertweet"},
	}, nil
}

func (m *mockMLClient) DiscoverAspects(_ context.Context, req mlclient.DiscoverAspectsRequest) (*mlclient.DiscoverAspectsResponse, error) {
	units := make([]mlclient.AnalysisUnitPayload, 0, len(req.Rows))
	unitIDs := make([]string, 0, len(req.Rows))
	for _, r := range req.Rows {
		uid := "u_" + strings.TrimSpace(strings.ReplaceAll(r.Text[:min(6, len(r.Text))], " ", "")) + "_" + string(rune('0'+r.SourceRowNumber))
		units = append(units, mlclient.AnalysisUnitPayload{
			UnitID:          uid,
			SourceRowNumber: r.SourceRowNumber,
			UnitIndex:       1,
			Text:            r.Text,
			NormalizedText:  strings.ToLower(r.Text),
		})
		unitIDs = append(unitIDs, uid)
	}
	return &mlclient.DiscoverAspectsResponse{
		Units: units,
		CandidateAspects: []mlclient.CandidateAspectPayload{
			{
				AspectKey:   "aspect_1",
				Name:        "Kebersihan & Toilet",
				Keywords:    []string{"toilet", "bersih", "kotor"},
				SampleTexts: []string{req.Rows[0].Text},
				UnitCount:   len(req.Rows),
				UnitIDs:     unitIDs,
			},
		},
		TotalRows:        len(req.Rows),
		ValidUnits:       len(units),
		ClusteringMethod: "agglomerative_cosine",
	}, nil
}

func (m *mockMLClient) AnalyzeSentiment(_ context.Context, req mlclient.AnalyzeSentimentRequest) (*mlclient.AnalyzeSentimentResponse, error) {
	preds := make([]mlclient.UnitPredictionPayload, 0, len(req.Units))
	for i, u := range req.Units {
		asp := req.Aspects[i%len(req.Aspects)]
		sent := "positive"
		probs := map[string]float64{"positive": 0.92, "neutral": 0.05, "negative": 0.03}
		if strings.Contains(strings.ToLower(u.Text), "kotor") || strings.Contains(strings.ToLower(u.Text), "mahal") {
			sent = "negative"
			probs = map[string]float64{"positive": 0.02, "neutral": 0.06, "negative": 0.92}
		}
		preds = append(preds, mlclient.UnitPredictionPayload{
			UnitID:           u.UnitID,
			SourceRowNumber:  u.SourceRowNumber,
			UnitIndex:        u.UnitIndex,
			Text:             u.Text,
			AspectID:         asp.ID,
			AspectName:       asp.Name,
			AspectSimilarity: 0.84,
			Sentiment:        sent,
			Confidence:       0.92,
			Probabilities:    probs,
		})
	}
	return &mlclient.AnalyzeSentimentResponse{
		Predictions: preds,
		ModelInfo:   map[string]any{"mode": "ensemble", "blending": "logit_temp"},
	}, nil
}

func setupTestServer(t *testing.T) (*httptest.Server, func()) {
	t.Helper()
	store, err := db.Open(":memory:")
	if err != nil {
		t.Fatalf("open db: %v", err)
	}
	tmpDemo := t.TempDir()
	demoCSV := "id,tanggal,domain,feedback\n1,2026-10-01,taman,Taman bersih sekali\n2,2026-10-02,taman,Toilet kotor dan parkir mahal\n"
	if err := os.WriteFile(filepath.Join(tmpDemo, "demo_taman_kota.csv"), []byte(demoCSV), 0o644); err != nil {
		t.Fatalf("write demo csv: %v", err)
	}

	tmpTestUpload := t.TempDir()
	testCSV := "id;tanggal;layanan;keluhan\n1;2026-08-25;Kurir;Paket cepat sampai tapi kardus penyok\n"
	if err := os.WriteFile(filepath.Join(tmpTestUpload, "06_logistik_ekspedisi_95rows.csv"), []byte(testCSV), 0o644); err != nil {
		t.Fatalf("write test upload csv: %v", err)
	}

	broker := service.NewEventBroker()
	svc := service.NewAnalysisService(store, &mockMLClient{}, broker, tmpDemo)
	svc.SetTestUploadDir(tmpTestUpload)
	srv := httptest.NewServer(NewRouter(svc, 10))
	return srv, func() {
		srv.Close()
		_ = store.Close()
	}
}

func waitForStatus(t *testing.T, baseURL, sessionID, wantStatus string) {
	t.Helper()
	deadline := time.Now().Add(5 * time.Second)
	for time.Now().Before(deadline) {
		resp, err := http.Get(baseURL + "/api/v1/sessions/" + sessionID)
		if err == nil {
			var detail struct {
				Session db.Session `json:"session"`
			}
			_ = json.NewDecoder(resp.Body).Decode(&detail)
			_ = resp.Body.Close()
			if detail.Session.Status == wantStatus {
				return
			}
			if detail.Session.Status == "failed" {
				t.Fatalf("session failed unexpectedly: %s", detail.Session.ErrorMessage)
			}
		}
		time.Sleep(25 * time.Millisecond)
	}
	t.Fatalf("timed out waiting for status %q", wantStatus)
}

func TestFullEndToEndAPIFlowWithSSEAndExport(t *testing.T) {
	srv, cleanup := setupTestServer(t)
	defer cleanup()

	// 1. Health & Demo Presets
	resp, err := http.Get(srv.URL + "/api/v1/health")
	if err != nil || resp.StatusCode != http.StatusOK {
		t.Fatalf("health failed: status=%v err=%v", resp, err)
	}
	_ = resp.Body.Close()

	resp, err = http.Get(srv.URL + "/api/v1/demo-presets")
	if err != nil || resp.StatusCode != http.StatusOK {
		t.Fatalf("demo presets failed: %v", err)
	}
	var presetsBody struct {
		Presets []service.DemoPreset `json:"presets"`
	}
	_ = json.NewDecoder(resp.Body).Decode(&presetsBody)
	_ = resp.Body.Close()
	if len(presetsBody.Presets) != 1 {
		t.Fatalf("expected 1 demo preset, got %d", len(presetsBody.Presets))
	}

	// 2. Upload CSV via multipart
	var body bytes.Buffer
	mw := multipart.NewWriter(&body)
	fw, _ := mw.CreateFormFile("file", "ulasan_taman.csv")
	_, _ = io.WriteString(fw, "id,tanggal,feedback\n1,2026-10-01,Taman rindang dan nyaman\n2,2026-10-02,Toilet umum sangat kotor\n3,2026-10-03,Tarif parkir terlalu mahal\n")
	_ = mw.WriteField("name", "Evaluasi Taman Kota")
	_ = mw.Close()

	req, _ := http.NewRequest(http.MethodPost, srv.URL+"/api/v1/sessions", &body)
	req.Header.Set("Content-Type", mw.FormDataContentType())
	resp, err = http.DefaultClient.Do(req)
	if err != nil || resp.StatusCode != http.StatusCreated {
		t.Fatalf("upload failed: status=%v err=%v", resp, err)
	}
	var created db.Session
	_ = json.NewDecoder(resp.Body).Decode(&created)
	_ = resp.Body.Close()
	if created.ValidRows != 3 {
		t.Fatalf("expected 3 valid rows, got %d", created.ValidRows)
	}

	// 3. Start Aspect Discovery & verify SSE stream delivers review_aspects
	sseDone := make(chan string, 1)
	go func() {
		r, err := http.Get(srv.URL + "/api/v1/sessions/" + created.ID + "/events")
		if err != nil {
			sseDone <- ""
			return
		}
		defer r.Body.Close()
		scanner := bufio.NewScanner(r.Body)
		var lastStatus string
		for scanner.Scan() {
			line := scanner.Text()
			if strings.HasPrefix(line, "data: ") {
				var evt service.ProgressEvent
				if json.Unmarshal([]byte(strings.TrimPrefix(line, "data: ")), &evt) == nil {
					lastStatus = evt.Status
				}
			}
		}
		sseDone <- lastStatus
	}()
	time.Sleep(30 * time.Millisecond)

	resp, err = http.Post(srv.URL+"/api/v1/sessions/"+created.ID+"/discover-aspects", "application/json", nil)
	if err != nil || resp.StatusCode != http.StatusAccepted {
		t.Fatalf("discover-aspects failed: %v", err)
	}
	_ = resp.Body.Close()

	waitForStatus(t, srv.URL, created.ID, "review_aspects")
	if gotSSE := <-sseDone; gotSSE != "review_aspects" {
		t.Fatalf("expected SSE terminal status 'review_aspects', got %q", gotSSE)
	}

	// 4. Human-in-the-Loop Aspect Review: rename + add manual aspect
	confirmPayload := `{"aspects":[{"id":"asp_1","name":"Kebersihan & Fasilitas","keywords":["toilet","kotor"]},{"name":"Parkir & Tarif","keywords":["parkir","mahal"],"is_manual":true}]}`
	putReq, _ := http.NewRequest(http.MethodPut, srv.URL+"/api/v1/sessions/"+created.ID+"/aspects", strings.NewReader(confirmPayload))
	putReq.Header.Set("Content-Type", "application/json")
	resp, err = http.DefaultClient.Do(putReq)
	if err != nil || resp.StatusCode != http.StatusOK {
		t.Fatalf("save aspects failed: %v", err)
	}
	_ = resp.Body.Close()

	// 5. Analyze Sentiment
	resp, err = http.Post(srv.URL+"/api/v1/sessions/"+created.ID+"/analyze", "application/json", nil)
	if err != nil || resp.StatusCode != http.StatusAccepted {
		t.Fatalf("analyze failed: %v", err)
	}
	_ = resp.Body.Close()
	waitForStatus(t, srv.URL, created.ID, "completed")

	// 6. Dashboard & Filter
	resp, err = http.Get(srv.URL + "/api/v1/sessions/" + created.ID + "/dashboard")
	if err != nil || resp.StatusCode != http.StatusOK {
		t.Fatalf("dashboard failed: %v", err)
	}
	var dash service.DashboardResponse
	_ = json.NewDecoder(resp.Body).Decode(&dash)
	_ = resp.Body.Close()
	if dash.TotalUnits != 3 || dash.NegativeCount != 2 || dash.PositiveCount != 1 {
		t.Fatalf("unexpected dashboard counts: total=%d pos=%d neg=%d", dash.TotalUnits, dash.PositiveCount, dash.NegativeCount)
	}
	if len(dash.AspectBreakdown) != 2 || len(dash.TopNegativeIssues) != 2 {
		t.Fatalf("unexpected breakdown=%d issues=%d", len(dash.AspectBreakdown), len(dash.TopNegativeIssues))
	}

	// 7. Executive Summary
	resp, err = http.Get(srv.URL + "/api/v1/executive")
	if err != nil || resp.StatusCode != http.StatusOK {
		t.Fatalf("executive failed: %v", err)
	}
	var execSummary service.ExecutiveSummary
	_ = json.NewDecoder(resp.Body).Decode(&execSummary)
	_ = resp.Body.Close()
	if execSummary.CompletedSessions != 1 || execSummary.TotalFeedback != 3 {
		t.Fatalf("unexpected executive summary: %+v", execSummary)
	}

	// 8. Export CSV & XLSX
	resp, err = http.Get(srv.URL + "/api/v1/sessions/" + created.ID + "/export?format=csv")
	if err != nil || resp.StatusCode != http.StatusOK {
		t.Fatalf("export csv failed: %v", err)
	}
	csvBytes, _ := io.ReadAll(resp.Body)
	_ = resp.Body.Close()
	if !strings.Contains(string(csvBytes), "Toilet umum sangat kotor") {
		t.Fatalf("csv export missing expected row")
	}

	resp, err = http.Get(srv.URL + "/api/v1/sessions/" + created.ID + "/export?format=xlsx")
	if err != nil || resp.StatusCode != http.StatusOK {
		t.Fatalf("export xlsx failed: %v", err)
	}
	xlsxBytes, _ := io.ReadAll(resp.Body)
	_ = resp.Body.Close()
	xl, err := excelize.OpenReader(bytes.NewReader(xlsxBytes))
	if err != nil {
		t.Fatalf("exported xlsx invalid: %v", err)
	}
	_ = xl.Close()

	// 9. Rename & Delete session
	patchReq, _ := http.NewRequest(http.MethodPatch, srv.URL+"/api/v1/sessions/"+created.ID, strings.NewReader(`{"name":"Taman Kota Final"}`))
	patchReq.Header.Set("Content-Type", "application/json")
	resp, err = http.DefaultClient.Do(patchReq)
	if err != nil || resp.StatusCode != http.StatusOK {
		t.Fatalf("rename failed: %v", err)
	}
	_ = resp.Body.Close()

	delReq, _ := http.NewRequest(http.MethodDelete, srv.URL+"/api/v1/sessions/"+created.ID, nil)
	resp, err = http.DefaultClient.Do(delReq)
	if err != nil || resp.StatusCode != http.StatusNoContent {
		t.Fatalf("delete failed: %v", err)
	}
	_ = resp.Body.Close()
}

func TestMultiSessionDiscoverDoesNotCollideUnitIDs(t *testing.T) {
	srv, cleanup := setupTestServer(t)
	defer cleanup()

	for _, name := range []string{"Sesi Pertama", "Sesi Kedua"} {
		body := `{"preset":"demo_taman_kota.csv","name":"` + name + `"}`
		resp, err := http.Post(srv.URL+"/api/v1/sessions", "application/json", strings.NewReader(body))
		if err != nil || resp.StatusCode != http.StatusCreated {
			t.Fatalf("create %s failed: %v", name, err)
		}
		var sess db.Session
		_ = json.NewDecoder(resp.Body).Decode(&sess)
		_ = resp.Body.Close()

		resp, err = http.Post(srv.URL+"/api/v1/sessions/"+sess.ID+"/discover-aspects", "", nil)
		if err != nil || resp.StatusCode != http.StatusAccepted {
			t.Fatalf("discover %s failed: %v", name, err)
		}
		_ = resp.Body.Close()

		waitForStatus(t, srv.URL, sess.ID, "review_aspects")
	}
}

func TestListAndDownloadTestDatasets(t *testing.T) {
	srv, cleanup := setupTestServer(t)
	defer cleanup()

	resp, err := http.Get(srv.URL + "/api/v1/test-datasets")
	if err != nil || resp.StatusCode != http.StatusOK {
		t.Fatalf("list test datasets failed: status=%v err=%v", resp, err)
	}
	var listResp struct {
		Datasets []service.TestDatasetInfo `json:"datasets"`
	}
	_ = json.NewDecoder(resp.Body).Decode(&listResp)
	_ = resp.Body.Close()
	if len(listResp.Datasets) != 1 || listResp.Datasets[0].RowCount != 1 {
		t.Fatalf("unexpected test datasets: %+v", listResp.Datasets)
	}

	resp, err = http.Get(srv.URL + "/api/v1/test-datasets/06_logistik_ekspedisi_95rows.csv")
	if err != nil || resp.StatusCode != http.StatusOK {
		t.Fatalf("download test dataset failed: %v", err)
	}
	body, _ := io.ReadAll(resp.Body)
	_ = resp.Body.Close()
	if !strings.Contains(string(body), "Paket cepat sampai") {
		t.Fatalf("downloaded csv missing content")
	}

	resp, err = http.Get(srv.URL + "/api/v1/test-datasets/..%2Fsecret.csv")
	if err != nil || (resp.StatusCode != http.StatusBadRequest && resp.StatusCode != http.StatusNotFound) {
		t.Fatalf("expected path traversal rejection, got %v", resp)
	}
	_ = resp.Body.Close()
}

func TestCORSAllowedOrigins(t *testing.T) {
	if isOriginAllowed("https://evil.example.com", "") {
		t.Fatal("empty ALLOWED_ORIGINS must reject cross-origin credentialed requests")
	}
	if isOriginAllowed("https://evil.example.com", "*") {
		t.Fatal("wildcard ALLOWED_ORIGINS must be rejected with credentials")
	}
	if !isOriginAllowed("https://svara.vercel.app", "https://svara.vercel.app, http://localhost:5173") {
		t.Fatal("listed origin should be allowed")
	}
	if isOriginAllowed("https://evil.example.com", "https://svara.vercel.app,http://localhost:5173") {
		t.Fatal("unlisted origin should be rejected")
	}
}

func TestClientIPUsesProxyAppendedAddress(t *testing.T) {
	tests := []struct {
		name       string
		remoteAddr string
		xff        string
		xri        string
		want       string
	}{
		{
			name:       "uses last forwarded address",
			remoteAddr: "192.0.2.1:8080",
			xff:        "198.51.100.10, 203.0.113.8",
			want:       "203.0.113.8",
		},
		{
			name:       "ignores invalid forwarded address",
			remoteAddr: "192.0.2.1:8080",
			xff:        "198.51.100.10, invalid",
			want:       "192.0.2.1",
		},
		{
			name:       "does not trust x real ip",
			remoteAddr: "192.0.2.1:8080",
			xri:        "198.51.100.10",
			want:       "192.0.2.1",
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			r := httptest.NewRequest(http.MethodGet, "/", nil)
			r.RemoteAddr = tt.remoteAddr
			r.Header.Set("X-Forwarded-For", tt.xff)
			r.Header.Set("X-Real-IP", tt.xri)
			if got := clientIP(r); got != tt.want {
				t.Fatalf("clientIP() = %q, want %q", got, tt.want)
			}
		})
	}
}

func TestSecuritySanitizers(t *testing.T) {
	for _, bad := range []string{"", "//evil.com", `/\evil.com`, "/workspace/../admin", "/ok\r\nX-Injected: 1"} {
		if got := sanitizeNextPath(bad); got != "/workspace" {
			t.Fatalf("expected /workspace for %q, got %q", bad, got)
		}
	}
	if got := sanitizeNextPath("/analyses/new"); got != "/analyses/new" {
		t.Fatalf("valid relative path rejected: %q", got)
	}
	if got := safeHeaderFilename("bad\"file\r\n.csv"); strings.ContainsAny(got, "\"\r\n") {
		t.Fatalf("unsafe header filename: %q", got)
	}
}
