package parser

import (
	"bytes"
	"strings"
	"testing"

	"github.com/xuri/excelize/v2"
)

func TestParseCSVStandardAndBOM(t *testing.T) {
	csvData := "\xef\xbb\xbfid,tanggal,ulasan\n1,2026-10-01,\"Makanannya enak sekali, pelayanan cepat\"\n2,2026-10-02,\"Parkir sempit\"\n"
	ds, err := ParseFile("restoran.csv", strings.NewReader(csvData))
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if ds.TotalRows != 2 {
		t.Fatalf("expected 2 rows, got %d", ds.TotalRows)
	}
	if ds.SuggestedTextCol != "ulasan" {
		t.Fatalf("expected suggested text column 'ulasan', got %q", ds.SuggestedTextCol)
	}
	if ds.SuggestedDateCol != "tanggal" {
		t.Fatalf("expected suggested date column 'tanggal', got %q", ds.SuggestedDateCol)
	}
}

func TestParseCSVMessySemicolonLazyQuotesAndUnevenColumns(t *testing.T) {
	// Semicolon delimiter, unescaped quote inside cell, missing trailing column on row 2
	messy := "id;feedback;catatan\n1;Aplikasi \"sangat\" lambat saat login;urgent\n2;OTP tidak pernah masuk\n\n3;Tampilan oke;biasa;kolom_ekstra\n"
	ds, err := ParseFile("messy.csv", strings.NewReader(messy))
	if err != nil {
		t.Fatalf("messy CSV should parse cleanly, got: %v", err)
	}
	if ds.TotalRows != 3 {
		t.Fatalf("expected 3 rows, got %d", ds.TotalRows)
	}
	if ds.SuggestedTextCol != "feedback" {
		t.Fatalf("expected 'feedback', got %q", ds.SuggestedTextCol)
	}
	if !strings.Contains(ds.Rows[0].Values["feedback"], "lambat") {
		t.Fatalf("unexpected row 0 feedback: %q", ds.Rows[0].Values["feedback"])
	}
	if ds.Rows[1].Values["feedback"] != "OTP tidak pernah masuk" {
		t.Fatalf("unexpected row 1 feedback: %q", ds.Rows[1].Values["feedback"])
	}
}

func TestParseCSVTabDelimited(t *testing.T) {
	tsv := "id\tkomentar\tdate\n1\tToilet bersih dan wangi\t2026-11-01\n2\tLampu taman mati\t2026-11-02\n"
	ds, err := ParseFile("taman.csv", strings.NewReader(tsv))
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if ds.SuggestedTextCol != "komentar" || ds.SuggestedDateCol != "date" {
		t.Fatalf("unexpected suggestions: text=%q date=%q", ds.SuggestedTextCol, ds.SuggestedDateCol)
	}
}

func TestParseXLSXValid(t *testing.T) {
	f := excelize.NewFile()
	defer f.Close()
	_ = f.SetSheetRow("Sheet1", "A1", &[]any{"id", "tanggal", "review"})
	_ = f.SetSheetRow("Sheet1", "A2", &[]any{1, "2026-10-10", "Kamar bersih dan AC dingin"})
	_ = f.SetSheetRow("Sheet1", "A3", &[]any{2, "2026-10-11", "WiFi lambat sekali"})

	var buf bytes.Buffer
	if err := f.Write(&buf); err != nil {
		t.Fatalf("failed to build xlsx: %v", err)
	}

	ds, err := ParseFile("hotel.xlsx", bytes.NewReader(buf.Bytes()))
	if err != nil {
		t.Fatalf("unexpected error parsing xlsx: %v", err)
	}
	if ds.TotalRows != 2 {
		t.Fatalf("expected 2 rows, got %d", ds.TotalRows)
	}
	if ds.SuggestedTextCol != "review" || ds.SuggestedDateCol != "tanggal" {
		t.Fatalf("unexpected suggestions: text=%q date=%q", ds.SuggestedTextCol, ds.SuggestedDateCol)
	}
}

func TestParseRejectsEmptyAndUnsupportedFormat(t *testing.T) {
	if _, err := ParseFile("notes.txt", strings.NewReader("hello")); err != ErrUnsupportedFormat {
		t.Fatalf("expected ErrUnsupportedFormat, got %v", err)
	}
	if _, err := ParseFile("empty.csv", strings.NewReader("   \n\n  ")); err != ErrEmptyDataset {
		t.Fatalf("expected ErrEmptyDataset, got %v", err)
	}
}
