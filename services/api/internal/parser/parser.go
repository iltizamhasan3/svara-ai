package parser

import (
	"bytes"
	"encoding/csv"
	"errors"
	"fmt"
	"io"
	"path/filepath"
	"strings"
	"unicode/utf8"

	"github.com/xuri/excelize/v2"
)

type Row struct {
	SourceRowNumber int               `json:"source_row_number"`
	Values          map[string]string `json:"values"`
}

type ParsedDataset struct {
	Filename         string              `json:"filename"`
	Headers          []string            `json:"headers"`
	Rows             []Row               `json:"-"`
	Preview          []map[string]string `json:"preview"`
	TotalRows        int                 `json:"total_rows"`
	SuggestedTextCol string              `json:"suggested_text_column"`
	SuggestedDateCol string              `json:"suggested_date_column"`
}

var (
	ErrUnsupportedFormat = errors.New("format file tidak didukung; gunakan file .csv atau .xlsx")
	ErrEmptyDataset      = errors.New("file tidak memiliki data yang dapat dibaca")
)

func ParseFile(filename string, r io.Reader) (*ParsedDataset, error) {
	ext := strings.ToLower(filepath.Ext(strings.TrimSpace(filename)))
	raw, err := io.ReadAll(r)
	if err != nil {
		return nil, fmt.Errorf("gagal membaca file: %w", err)
	}
	if len(bytes.TrimSpace(raw)) == 0 {
		return nil, ErrEmptyDataset
	}

	switch ext {
	case ".csv":
		return parseCSV(filename, raw)
	case ".xlsx":
		return parseXLSX(filename, raw)
	default:
		return nil, ErrUnsupportedFormat
	}
}

func sanitizeUTF8(raw []byte) string {
	raw = bytes.TrimPrefix(raw, []byte{0xEF, 0xBB, 0xBF})
	var s string
	if utf8.Valid(raw) {
		s = string(raw)
	} else {
		// Fallback Latin-1 byte-to-rune conversion so messy Windows-1252/Latin-1 CSVs remain readable.
		var b strings.Builder
		b.Grow(len(raw))
		for _, c := range raw {
			b.WriteRune(rune(c))
		}
		s = b.String()
	}
	s = strings.ReplaceAll(s, "\r\n", "\n")
	s = strings.ReplaceAll(s, "\r", "\n")
	return s
}

func detectDelimiter(content string) rune {
	candidates := []rune{',', ';', '\t', '|'}
	lines := make([]string, 0, 5)
	for _, line := range strings.Split(content, "\n") {
		trimmed := strings.TrimSpace(line)
		if trimmed != "" {
			lines = append(lines, trimmed)
			if len(lines) == 5 {
				break
			}
		}
	}
	if len(lines) == 0 {
		return ','
	}

	bestDelim := ','
	bestScore := -1
	for _, delim := range candidates {
		counts := make([]int, 0, len(lines))
		for _, line := range lines {
			counts = append(counts, strings.Count(line, string(delim)))
		}
		if counts[0] == 0 {
			continue
		}
		consistent := 0
		for _, c := range counts {
			if c == counts[0] {
				consistent++
			}
		}
		score := consistent*100 + counts[0]
		if score > bestScore {
			bestScore = score
			bestDelim = delim
		}
	}
	return bestDelim
}

func normalizeHeaders(rawHeaders []string) []string {
	headers := make([]string, len(rawHeaders))
	seen := make(map[string]int, len(rawHeaders))
	for i, h := range rawHeaders {
		clean := strings.TrimSpace(strings.TrimPrefix(h, "\ufeff"))
		if clean == "" {
			clean = fmt.Sprintf("kolom_%d", i+1)
		}
		key := strings.ToLower(clean)
		if count, exists := seen[key]; exists {
			seen[key] = count + 1
			clean = fmt.Sprintf("%s_%d", clean, count+1)
		} else {
			seen[key] = 1
		}
		headers[i] = clean
	}
	return headers
}

func parseCSV(filename string, raw []byte) (*ParsedDataset, error) {
	content := sanitizeUTF8(raw)
	delim := detectDelimiter(content)

	reader := csv.NewReader(strings.NewReader(content))
	reader.Comma = delim
	reader.LazyQuotes = true
	reader.FieldsPerRecord = -1
	reader.TrimLeadingSpace = true

	var records [][]string
	for {
		rec, err := reader.Read()
		if errors.Is(err, io.EOF) {
			break
		}
		if err != nil {
			// Skip severely malformed lines rather than crashing the entire upload.
			continue
		}
		allEmpty := true
		for _, cell := range rec {
			if strings.TrimSpace(cell) != "" {
				allEmpty = false
				break
			}
		}
		if !allEmpty {
			records = append(records, rec)
		}
	}
	if len(records) < 2 {
		return nil, ErrEmptyDataset
	}
	return buildDataset(filename, records[0], records[1:])
}

func parseXLSX(filename string, raw []byte) (*ParsedDataset, error) {
	xl, err := excelize.OpenReader(bytes.NewReader(raw))
	if err != nil {
		return nil, fmt.Errorf("file XLSX tidak valid atau rusak: %w", err)
	}
	defer xl.Close()

	for _, sheet := range xl.GetSheetList() {
		allRows, err := xl.GetRows(sheet)
		if err != nil || len(allRows) < 2 {
			continue
		}
		nonEmpty := make([][]string, 0, len(allRows))
		for _, row := range allRows {
			hasValue := false
			for _, cell := range row {
				if strings.TrimSpace(cell) != "" {
					hasValue = true
					break
				}
			}
			if hasValue {
				nonEmpty = append(nonEmpty, row)
			}
		}
		if len(nonEmpty) >= 2 {
			return buildDataset(filename, nonEmpty[0], nonEmpty[1:])
		}
	}
	return nil, ErrEmptyDataset
}

func buildDataset(filename string, rawHeader []string, dataRecords [][]string) (*ParsedDataset, error) {
	maxCols := len(rawHeader)
	for _, rec := range dataRecords {
		if len(rec) > maxCols {
			maxCols = len(rec)
		}
	}
	paddedHeader := make([]string, maxCols)
	copy(paddedHeader, rawHeader)
	headers := normalizeHeaders(paddedHeader)

	rows := make([]Row, 0, len(dataRecords))
	preview := make([]map[string]string, 0, 10)
	for i, rec := range dataRecords {
		values := make(map[string]string, len(headers))
		for colIdx, h := range headers {
			if colIdx < len(rec) {
				values[h] = strings.TrimSpace(rec[colIdx])
			} else {
				values[h] = ""
			}
		}
		rows = append(rows, Row{
			SourceRowNumber: i + 1,
			Values:          values,
		})
		if len(preview) < 10 {
			preview = append(preview, values)
		}
	}
	if len(rows) == 0 {
		return nil, ErrEmptyDataset
	}

	suggestedText := suggestTextColumn(headers, rows)
	suggestedDate := suggestDateColumn(headers, suggestedText)

	return &ParsedDataset{
		Filename:         filepath.Base(filename),
		Headers:          headers,
		Rows:             rows,
		Preview:          preview,
		TotalRows:        len(rows),
		SuggestedTextCol: suggestedText,
		SuggestedDateCol: suggestedDate,
	}, nil
}

func suggestTextColumn(headers []string, rows []Row) string {
	preferred := []string{"feedback", "ulasan", "review", "komentar", "keluhan", "content", "text", "teks", "pesan", "aspirasi"}
	for _, h := range headers {
		low := strings.ToLower(h)
		for _, kw := range preferred {
			if strings.Contains(low, kw) {
				return h
			}
		}
	}

	// Fallback: column with highest average non-empty text length across first 100 rows.
	bestCol := headers[0]
	bestAvg := -1.0
	limit := len(rows)
	if limit > 100 {
		limit = 100
	}
	for _, h := range headers {
		totalLen := 0
		count := 0
		for i := 0; i < limit; i++ {
			v := strings.TrimSpace(rows[i].Values[h])
			if v != "" {
				totalLen += utf8.RuneCountInString(v)
				count++
			}
		}
		if count > 0 {
			avg := float64(totalLen) / float64(count)
			if avg > bestAvg {
				bestAvg = avg
				bestCol = h
			}
		}
	}
	return bestCol
}

func suggestDateColumn(headers []string, textCol string) string {
	dateKeywords := []string{"tanggal", "date", "waktu", "created", "timestamp"}
	for _, h := range headers {
		if h == textCol {
			continue
		}
		low := strings.ToLower(h)
		if low == "at" {
			return h
		}
		for _, kw := range dateKeywords {
			if strings.Contains(low, kw) {
				return h
			}
		}
	}
	return ""
}
