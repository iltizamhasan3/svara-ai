package mlclient

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"
)

type HealthResponse struct {
	Status          string   `json:"status"`
	ModelsLoaded    bool     `json:"models_loaded"`
	EmbeddingModel  string   `json:"embedding_model"`
	SentimentMode   string   `json:"sentiment_mode"`
	SentimentModels []string `json:"sentiment_models"`
}

type FeedbackRowInput struct {
	SourceRowNumber int    `json:"source_row_number"`
	Text            string `json:"text"`
}

type DiscoverAspectsRequest struct {
	Rows       []FeedbackRowInput `json:"rows"`
	MinAspects int                `json:"min_aspects"`
	MaxAspects int                `json:"max_aspects"`
}

type AnalysisUnitPayload struct {
	UnitID          string `json:"unit_id"`
	SourceRowNumber int    `json:"source_row_number"`
	UnitIndex       int    `json:"unit_index"`
	Text            string `json:"text"`
	NormalizedText  string `json:"normalized_text"`
}

type CandidateAspectPayload struct {
	AspectKey   string   `json:"aspect_key"`
	Name        string   `json:"name"`
	Keywords    []string `json:"keywords"`
	SampleTexts []string `json:"sample_texts"`
	UnitCount   int      `json:"unit_count"`
	UnitIDs     []string `json:"unit_ids"`
}

type DiscoverAspectsResponse struct {
	Units            []AnalysisUnitPayload    `json:"units"`
	CandidateAspects []CandidateAspectPayload `json:"candidate_aspects"`
	TotalRows        int                      `json:"total_rows"`
	ValidUnits       int                      `json:"valid_units"`
	ClusteringMethod string                   `json:"clustering_method"`
}

type ConfirmedAspectInput struct {
	ID          string   `json:"id"`
	Name        string   `json:"name"`
	Keywords    []string `json:"keywords"`
	SampleTexts []string `json:"sample_texts,omitempty"`
}

type UnitInput struct {
	UnitID          string `json:"unit_id"`
	SourceRowNumber int    `json:"source_row_number"`
	UnitIndex       int    `json:"unit_index"`
	Text            string `json:"text"`
}

type AnalyzeSentimentRequest struct {
	Units               []UnitInput            `json:"units"`
	Aspects             []ConfirmedAspectInput `json:"aspects"`
	SimilarityThreshold float64                `json:"similarity_threshold"`
}

type UnitPredictionPayload struct {
	UnitID           string             `json:"unit_id"`
	SourceRowNumber  int                `json:"source_row_number"`
	UnitIndex        int                `json:"unit_index"`
	Text             string             `json:"text"`
	AspectID         string             `json:"aspect_id"`
	AspectName       string             `json:"aspect_name"`
	AspectSimilarity float64            `json:"aspect_similarity"`
	Sentiment        string             `json:"sentiment"`
	Confidence       float64            `json:"confidence"`
	Probabilities    map[string]float64 `json:"probabilities"`
}

type AnalyzeSentimentResponse struct {
	Predictions []UnitPredictionPayload `json:"predictions"`
	ModelInfo   map[string]any          `json:"model_info"`
}

type Client interface {
	Health(ctx context.Context) (*HealthResponse, error)
	DiscoverAspects(ctx context.Context, req DiscoverAspectsRequest) (*DiscoverAspectsResponse, error)
	AnalyzeSentiment(ctx context.Context, req AnalyzeSentimentRequest) (*AnalyzeSentimentResponse, error)
}

type HTTPClient struct {
	baseURL    string
	httpClient *http.Client
}

func NewHTTPClient(baseURL string) *HTTPClient {
	return &HTTPClient{
		baseURL: strings.TrimRight(baseURL, "/"),
		httpClient: &http.Client{
			Timeout: 180 * time.Second,
		},
	}
}

func (c *HTTPClient) Health(ctx context.Context) (*HealthResponse, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, c.baseURL+"/health", nil)
	if err != nil {
		return nil, err
	}
	var out HealthResponse
	if err := c.doJSON(req, &out); err != nil {
		return nil, err
	}
	return &out, nil
}

func (c *HTTPClient) DiscoverAspects(ctx context.Context, payload DiscoverAspectsRequest) (*DiscoverAspectsResponse, error) {
	body, err := json.Marshal(payload)
	if err != nil {
		return nil, err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.baseURL+"/ml/discover-aspects", bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	var out DiscoverAspectsResponse
	if err := c.doJSON(req, &out); err != nil {
		return nil, err
	}
	return &out, nil
}

func (c *HTTPClient) AnalyzeSentiment(ctx context.Context, payload AnalyzeSentimentRequest) (*AnalyzeSentimentResponse, error) {
	body, err := json.Marshal(payload)
	if err != nil {
		return nil, err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.baseURL+"/ml/analyze-sentiment", bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	var out AnalyzeSentimentResponse
	if err := c.doJSON(req, &out); err != nil {
		return nil, err
	}
	return &out, nil
}

func (c *HTTPClient) doJSON(req *http.Request, target any) error {
	resp, err := c.httpClient.Do(req)
	if err != nil {
		return fmt.Errorf("ml service request failed: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		msg, _ := io.ReadAll(io.LimitReader(resp.Body, 4096))
		return fmt.Errorf("ml service returned status %d: %s", resp.StatusCode, strings.TrimSpace(string(msg)))
	}
	if err := json.NewDecoder(resp.Body).Decode(target); err != nil {
		return fmt.Errorf("failed to decode ml service response: %w", err)
	}
	return nil
}
