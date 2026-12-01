package db

import (
	"context"
	"testing"
)

func TestStoreSessionCRUDAndCascadeDelete(t *testing.T) {
	store, err := Open(":memory:")
	if err != nil {
		t.Fatalf("open sqlite: %v", err)
	}
	defer store.Close()

	ctx := context.Background()
	sess := &Session{
		ID:          "sess-1",
		Name:        "Ulasan Restoran",
		Filename:    "restoran.csv",
		TextColumn:  "feedback",
		DateColumn:  "tanggal",
		Headers:     []string{"id", "tanggal", "feedback"},
		Preview:     []map[string]string{{"id": "1", "feedback": "Enak"}},
		TotalRows:   2,
		ValidRows:   2,
		SkippedRows: 0,
		Status:      "uploaded",
	}
	if err := store.CreateSession(ctx, sess); err != nil {
		t.Fatalf("create session: %v", err)
	}

	if err := store.ReplaceFeedbackRows(ctx, "sess-1", []FeedbackRow{
		{ID: "r1", SourceRowNumber: 1, RawText: "Makanannya enak", FeedbackDate: "2026-10-01"},
		{ID: "r2", SourceRowNumber: 2, RawText: "Parkir mahal", FeedbackDate: "2026-10-02"},
	}); err != nil {
		t.Fatalf("insert rows: %v", err)
	}

	if err := store.ReplaceAspects(ctx, "sess-1", []Aspect{
		{ID: "a1", Name: "Rasa & Menu", Keywords: []string{"makanan", "enak"}, SampleTexts: []string{"Makanannya enak"}, UnitCount: 1, Status: "confirmed"},
	}); err != nil {
		t.Fatalf("insert aspects: %v", err)
	}

	if err := store.ReplaceUnitPredictions(ctx, "sess-1", []UnitPrediction{
		{
			ID: "p1", UnitID: "u1", SourceRowNumber: 1, UnitIndex: 1, Text: "Makanannya enak",
			FeedbackDate: "2026-10-01", AspectID: "a1", AspectName: "Rasa & Menu",
			AspectSimilarity: 0.88, Sentiment: "positive", Confidence: 0.95,
			ProbPositive: 0.95, ProbNeutral: 0.03, ProbNegative: 0.02,
		},
	}); err != nil {
		t.Fatalf("insert predictions: %v", err)
	}

	// Rename
	if err := store.UpdateSessionMeta(ctx, "sess-1", "Restoran Oktober", "feedback", "tanggal"); err != nil {
		t.Fatalf("update meta: %v", err)
	}
	got, err := store.GetSession(ctx, "sess-1")
	if err != nil || got.Name != "Restoran Oktober" {
		t.Fatalf("unexpected session after rename: %+v, err=%v", got, err)
	}

	// Delete cascade
	if err := store.DeleteSession(ctx, "sess-1"); err != nil {
		t.Fatalf("delete session: %v", err)
	}
	if _, err := store.GetSession(ctx, "sess-1"); err != ErrNotFound {
		t.Fatalf("expected ErrNotFound after delete, got %v", err)
	}
	preds, err := store.GetUnitPredictions(ctx, "sess-1")
	if err != nil || len(preds) != 0 {
		t.Fatalf("expected cascaded delete on unit_predictions, got len=%d err=%v", len(preds), err)
	}
}
