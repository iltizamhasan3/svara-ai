package db

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"

	_ "modernc.org/sqlite"
)

var ErrNotFound = errors.New("data tidak ditemukan")

type Session struct {
	ID            string              `json:"id"`
	UserID        string              `json:"user_id,omitempty"`
	Name          string              `json:"name"`
	Filename      string              `json:"filename"`
	TextColumn    string              `json:"text_column"`
	DateColumn    string              `json:"date_column"`
	Headers       []string            `json:"headers"`
	Preview       []map[string]string `json:"preview"`
	TotalRows     int                 `json:"total_rows"`
	ValidRows     int                 `json:"valid_rows"`
	SkippedRows   int                 `json:"skipped_rows"`
	Status        string              `json:"status"`
	Progress      int                 `json:"progress"`
	CurrentStage  string              `json:"current_stage"`
	ErrorMessage  string              `json:"error_message"`
	ModelInfo     map[string]any      `json:"model_info,omitempty"`
	CreatedAt     string              `json:"created_at"`
	UpdatedAt     string              `json:"updated_at"`
}

type FeedbackRow struct {
	ID              string `json:"id"`
	SessionID       string `json:"session_id"`
	SourceRowNumber int    `json:"source_row_number"`
	RawText         string `json:"raw_text"`
	FeedbackDate    string `json:"feedback_date"`
}

type AnalysisUnit struct {
	ID              string `json:"unit_id"`
	SessionID       string `json:"session_id"`
	RowID           string `json:"row_id"`
	SourceRowNumber int    `json:"source_row_number"`
	UnitIndex       int    `json:"unit_index"`
	Text            string `json:"text"`
	NormalizedText  string `json:"normalized_text"`
}

type Aspect struct {
	ID          string   `json:"id"`
	SessionID   string   `json:"session_id"`
	Name        string   `json:"name"`
	Keywords    []string `json:"keywords"`
	SampleTexts []string `json:"sample_texts"`
	UnitCount   int      `json:"unit_count"`
	Status      string   `json:"status"` // candidate | confirmed | excluded
	IsManual    bool     `json:"is_manual"`
}

type UnitPrediction struct {
	ID               string  `json:"id"`
	SessionID        string  `json:"session_id"`
	UnitID           string  `json:"unit_id"`
	SourceRowNumber  int     `json:"source_row_number"`
	UnitIndex        int     `json:"unit_index"`
	Text             string  `json:"text"`
	FeedbackDate     string  `json:"feedback_date"`
	AspectID         string  `json:"aspect_id"`
	AspectName       string  `json:"aspect_name"`
	AspectSimilarity float64 `json:"aspect_similarity"`
	Sentiment        string  `json:"sentiment"`
	Confidence       float64 `json:"confidence"`
	ProbPositive     float64 `json:"prob_positive"`
	ProbNeutral      float64 `json:"prob_neutral"`
	ProbNegative     float64 `json:"prob_negative"`
}

type Store struct {
	db *sql.DB
}

func Open(path string) (*Store, error) {
	if path != ":memory:" && !strings.HasPrefix(path, "file:") {
		if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
			return nil, fmt.Errorf("gagal membuat direktori database: %w", err)
		}
	}

	conn, err := sql.Open("sqlite", path)
	if err != nil {
		return nil, fmt.Errorf("gagal membuka sqlite: %w", err)
	}
	// Single connection prevents SQLITE_BUSY under concurrent goroutines and keeps :memory: shared.
	conn.SetMaxOpenConns(1)

	pragmas := []string{
		"PRAGMA foreign_keys = ON;",
		"PRAGMA busy_timeout = 5000;",
	}
	if path != ":memory:" {
		pragmas = append(pragmas, "PRAGMA journal_mode = WAL;")
	}
	for _, p := range pragmas {
		if _, err := conn.Exec(p); err != nil {
			_ = conn.Close()
			return nil, fmt.Errorf("gagal menjalankan pragma %q: %w", p, err)
		}
	}

	s := &Store{db: conn}
	if err := s.migrate(); err != nil {
		_ = conn.Close()
		return nil, err
	}
	return s, nil
}

func (s *Store) Close() error {
	return s.db.Close()
}

func (s *Store) Ping(ctx context.Context) error {
	return s.db.PingContext(ctx)
}

func (s *Store) migrate() error {
	schema := `
CREATE TABLE IF NOT EXISTS sessions (
	id TEXT PRIMARY KEY,
	name TEXT NOT NULL,
	filename TEXT NOT NULL,
	text_column TEXT NOT NULL,
	date_column TEXT NOT NULL DEFAULT '',
	headers_json TEXT NOT NULL DEFAULT '[]',
	preview_json TEXT NOT NULL DEFAULT '[]',
	total_rows INTEGER NOT NULL DEFAULT 0,
	valid_rows INTEGER NOT NULL DEFAULT 0,
	skipped_rows INTEGER NOT NULL DEFAULT 0,
	status TEXT NOT NULL DEFAULT 'uploaded',
	progress INTEGER NOT NULL DEFAULT 0,
	current_stage TEXT NOT NULL DEFAULT '',
	error_message TEXT NOT NULL DEFAULT '',
	model_info_json TEXT NOT NULL DEFAULT '{}',
	created_at TEXT NOT NULL,
	updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS feedback_rows (
	id TEXT PRIMARY KEY,
	session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
	source_row_number INTEGER NOT NULL,
	raw_text TEXT NOT NULL,
	feedback_date TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_feedback_rows_session ON feedback_rows(session_id);

CREATE TABLE IF NOT EXISTS analysis_units (
	id TEXT PRIMARY KEY,
	session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
	row_id TEXT NOT NULL DEFAULT '',
	source_row_number INTEGER NOT NULL,
	unit_index INTEGER NOT NULL,
	text TEXT NOT NULL,
	normalized_text TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_analysis_units_session ON analysis_units(session_id);

CREATE TABLE IF NOT EXISTS aspects (
	id TEXT PRIMARY KEY,
	session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
	name TEXT NOT NULL,
	keywords_json TEXT NOT NULL DEFAULT '[]',
	sample_texts_json TEXT NOT NULL DEFAULT '[]',
	unit_count INTEGER NOT NULL DEFAULT 0,
	status TEXT NOT NULL DEFAULT 'candidate',
	is_manual INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_aspects_session ON aspects(session_id);

CREATE TABLE IF NOT EXISTS unit_predictions (
	id TEXT PRIMARY KEY,
	session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
	unit_id TEXT NOT NULL,
	source_row_number INTEGER NOT NULL,
	unit_index INTEGER NOT NULL,
	text TEXT NOT NULL,
	feedback_date TEXT NOT NULL DEFAULT '',
	aspect_id TEXT NOT NULL,
	aspect_name TEXT NOT NULL,
	aspect_similarity REAL NOT NULL DEFAULT 0,
	sentiment TEXT NOT NULL,
	confidence REAL NOT NULL DEFAULT 0,
	prob_positive REAL NOT NULL DEFAULT 0,
	prob_neutral REAL NOT NULL DEFAULT 0,
	prob_negative REAL NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_unit_predictions_session ON unit_predictions(session_id);
CREATE INDEX IF NOT EXISTS idx_unit_predictions_aspect ON unit_predictions(session_id, aspect_id);

CREATE TABLE IF NOT EXISTS users (
	id TEXT PRIMARY KEY,
	provider TEXT NOT NULL,
	provider_user_id TEXT NOT NULL,
	email TEXT NOT NULL DEFAULT '',
	name TEXT NOT NULL DEFAULT '',
	avatar_url TEXT NOT NULL DEFAULT '',
	created_at TEXT NOT NULL,
	updated_at TEXT NOT NULL,
	UNIQUE(provider, provider_user_id)
);

CREATE TABLE IF NOT EXISTS auth_sessions (
	token_hash TEXT PRIMARY KEY,
	user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
	expires_at TEXT NOT NULL,
	created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_auth_sessions_user ON auth_sessions(user_id);
`
	if _, err := s.db.Exec(schema); err != nil {
		return err
	}
	// Idempotent column migration for existing SQLite databases.
	if _, err := s.db.Exec(`ALTER TABLE sessions ADD COLUMN user_id TEXT NOT NULL DEFAULT ''`); err != nil {
		if !strings.Contains(strings.ToLower(err.Error()), "duplicate column") {
			return err
		}
	}
	if _, err := s.db.Exec(`CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id)`); err != nil {
		return err
	}
	return nil
}

func nowISO() string {
	return time.Now().UTC().Format(time.RFC3339)
}

func (s *Store) CreateSession(ctx context.Context, sess *Session) error {
	now := nowISO()
	if sess.CreatedAt == "" {
		sess.CreatedAt = now
	}
	sess.UpdatedAt = now
	headersJSON, _ := json.Marshal(sess.Headers)
	previewJSON, _ := json.Marshal(sess.Preview)
	modelJSON, _ := json.Marshal(sess.ModelInfo)
	if len(modelJSON) == 0 || string(modelJSON) == "null" {
		modelJSON = []byte("{}")
	}

	_, err := s.db.ExecContext(ctx, `
		INSERT INTO sessions (
			id, user_id, name, filename, text_column, date_column, headers_json, preview_json,
			total_rows, valid_rows, skipped_rows, status, progress, current_stage,
			error_message, model_info_json, created_at, updated_at
		) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
	`,
		sess.ID, sess.UserID, sess.Name, sess.Filename, sess.TextColumn, sess.DateColumn,
		string(headersJSON), string(previewJSON),
		sess.TotalRows, sess.ValidRows, sess.SkippedRows,
		sess.Status, sess.Progress, sess.CurrentStage,
		sess.ErrorMessage, string(modelJSON), sess.CreatedAt, sess.UpdatedAt,
	)
	return err
}

func scanSession(scanner interface{ Scan(dest ...any) error }) (*Session, error) {
	var sess Session
	var headersJSON, previewJSON, modelJSON string
	err := scanner.Scan(
		&sess.ID, &sess.UserID, &sess.Name, &sess.Filename, &sess.TextColumn, &sess.DateColumn,
		&headersJSON, &previewJSON,
		&sess.TotalRows, &sess.ValidRows, &sess.SkippedRows,
		&sess.Status, &sess.Progress, &sess.CurrentStage,
		&sess.ErrorMessage, &modelJSON, &sess.CreatedAt, &sess.UpdatedAt,
	)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	_ = json.Unmarshal([]byte(headersJSON), &sess.Headers)
	_ = json.Unmarshal([]byte(previewJSON), &sess.Preview)
	_ = json.Unmarshal([]byte(modelJSON), &sess.ModelInfo)
	if sess.Headers == nil {
		sess.Headers = []string{}
	}
	if sess.Preview == nil {
		sess.Preview = []map[string]string{}
	}
	return &sess, nil
}

func (s *Store) GetSession(ctx context.Context, id string) (*Session, error) {
	row := s.db.QueryRowContext(ctx, `
		SELECT id, user_id, name, filename, text_column, date_column, headers_json, preview_json,
		       total_rows, valid_rows, skipped_rows, status, progress, current_stage,
		       error_message, model_info_json, created_at, updated_at
		FROM sessions WHERE id = ?
	`, id)
	return scanSession(row)
}

func (s *Store) ListSessions(ctx context.Context) ([]Session, error) {
	return s.ListSessionsByUser(ctx, "")
}

func (s *Store) ListSessionsByUser(ctx context.Context, userID string) ([]Session, error) {
	var (
		rows *sql.Rows
		err  error
	)
	if strings.TrimSpace(userID) == "" {
		rows, err = s.db.QueryContext(ctx, `
			SELECT id, user_id, name, filename, text_column, date_column, headers_json, preview_json,
			       total_rows, valid_rows, skipped_rows, status, progress, current_stage,
			       error_message, model_info_json, created_at, updated_at
			FROM sessions ORDER BY created_at DESC
		`)
	} else {
		rows, err = s.db.QueryContext(ctx, `
			SELECT id, user_id, name, filename, text_column, date_column, headers_json, preview_json,
			       total_rows, valid_rows, skipped_rows, status, progress, current_stage,
			       error_message, model_info_json, created_at, updated_at
			FROM sessions WHERE user_id = ? ORDER BY created_at DESC
		`, userID)
	}
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := []Session{}
	for rows.Next() {
		sess, err := scanSession(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, *sess)
	}
	return out, rows.Err()
}

func (s *Store) UpdateSessionMeta(ctx context.Context, id, name, textCol, dateCol string) error {
	res, err := s.db.ExecContext(ctx, `
		UPDATE sessions SET name = ?, text_column = ?, date_column = ?, updated_at = ?
		WHERE id = ?
	`, name, textCol, dateCol, nowISO(), id)
	if err != nil {
		return err
	}
	n, _ := res.RowsAffected()
	if n == 0 {
		return ErrNotFound
	}
	return nil
}

func (s *Store) UpdateSessionStatus(ctx context.Context, id, status string, progress int, stage, errMsg string, modelInfo map[string]any) error {
	if modelInfo != nil {
		modelJSON, _ := json.Marshal(modelInfo)
		_, err := s.db.ExecContext(ctx, `
			UPDATE sessions
			SET status = ?, progress = ?, current_stage = ?, error_message = ?, model_info_json = ?, updated_at = ?
			WHERE id = ?
		`, status, progress, stage, errMsg, string(modelJSON), nowISO(), id)
		return err
	}
	_, err := s.db.ExecContext(ctx, `
		UPDATE sessions
		SET status = ?, progress = ?, current_stage = ?, error_message = ?, updated_at = ?
		WHERE id = ?
	`, status, progress, stage, errMsg, nowISO(), id)
	return err
}

func (s *Store) DeleteSession(ctx context.Context, id string) error {
	res, err := s.db.ExecContext(ctx, `DELETE FROM sessions WHERE id = ?`, id)
	if err != nil {
		return err
	}
	n, _ := res.RowsAffected()
	if n == 0 {
		return ErrNotFound
	}
	return nil
}

func (s *Store) ReplaceFeedbackRows(ctx context.Context, sessionID string, rows []FeedbackRow) error {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback() }()

	if _, err := tx.ExecContext(ctx, `DELETE FROM feedback_rows WHERE session_id = ?`, sessionID); err != nil {
		return err
	}
	stmt, err := tx.PrepareContext(ctx, `
		INSERT INTO feedback_rows (id, session_id, source_row_number, raw_text, feedback_date)
		VALUES (?, ?, ?, ?, ?)
	`)
	if err != nil {
		return err
	}
	defer stmt.Close()

	for _, r := range rows {
		if _, err := stmt.ExecContext(ctx, r.ID, sessionID, r.SourceRowNumber, r.RawText, r.FeedbackDate); err != nil {
			return err
		}
	}
	return tx.Commit()
}

func (s *Store) GetFeedbackRows(ctx context.Context, sessionID string) ([]FeedbackRow, error) {
	rows, err := s.db.QueryContext(ctx, `
		SELECT id, session_id, source_row_number, raw_text, feedback_date
		FROM feedback_rows WHERE session_id = ? ORDER BY source_row_number ASC
	`, sessionID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := []FeedbackRow{}
	for rows.Next() {
		var r FeedbackRow
		if err := rows.Scan(&r.ID, &r.SessionID, &r.SourceRowNumber, &r.RawText, &r.FeedbackDate); err != nil {
			return nil, err
		}
		out = append(out, r)
	}
	return out, rows.Err()
}

func (s *Store) ReplaceAnalysisUnits(ctx context.Context, sessionID string, units []AnalysisUnit) error {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback() }()

	if _, err := tx.ExecContext(ctx, `DELETE FROM analysis_units WHERE session_id = ?`, sessionID); err != nil {
		return err
	}
	stmt, err := tx.PrepareContext(ctx, `
		INSERT INTO analysis_units (id, session_id, row_id, source_row_number, unit_index, text, normalized_text)
		VALUES (?, ?, ?, ?, ?, ?, ?)
	`)
	if err != nil {
		return err
	}
	defer stmt.Close()

	for _, u := range units {
		if _, err := stmt.ExecContext(ctx, u.ID, sessionID, u.RowID, u.SourceRowNumber, u.UnitIndex, u.Text, u.NormalizedText); err != nil {
			return err
		}
	}
	return tx.Commit()
}

func (s *Store) GetAnalysisUnits(ctx context.Context, sessionID string) ([]AnalysisUnit, error) {
	rows, err := s.db.QueryContext(ctx, `
		SELECT id, session_id, row_id, source_row_number, unit_index, text, normalized_text
		FROM analysis_units WHERE session_id = ? ORDER BY source_row_number ASC, unit_index ASC
	`, sessionID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := []AnalysisUnit{}
	for rows.Next() {
		var u AnalysisUnit
		if err := rows.Scan(&u.ID, &u.SessionID, &u.RowID, &u.SourceRowNumber, &u.UnitIndex, &u.Text, &u.NormalizedText); err != nil {
			return nil, err
		}
		out = append(out, u)
	}
	return out, rows.Err()
}

func (s *Store) ReplaceAspects(ctx context.Context, sessionID string, aspects []Aspect) error {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback() }()

	if _, err := tx.ExecContext(ctx, `DELETE FROM aspects WHERE session_id = ?`, sessionID); err != nil {
		return err
	}
	stmt, err := tx.PrepareContext(ctx, `
		INSERT INTO aspects (id, session_id, name, keywords_json, sample_texts_json, unit_count, status, is_manual)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?)
	`)
	if err != nil {
		return err
	}
	defer stmt.Close()

	for _, a := range aspects {
		kwJSON, _ := json.Marshal(a.Keywords)
		sampleJSON, _ := json.Marshal(a.SampleTexts)
		isManualInt := 0
		if a.IsManual {
			isManualInt = 1
		}
		if _, err := stmt.ExecContext(ctx, a.ID, sessionID, a.Name, string(kwJSON), string(sampleJSON), a.UnitCount, a.Status, isManualInt); err != nil {
			return err
		}
	}
	return tx.Commit()
}

func (s *Store) GetAspects(ctx context.Context, sessionID string) ([]Aspect, error) {
	rows, err := s.db.QueryContext(ctx, `
		SELECT id, session_id, name, keywords_json, sample_texts_json, unit_count, status, is_manual
		FROM aspects WHERE session_id = ? ORDER BY unit_count DESC, name ASC
	`, sessionID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := []Aspect{}
	for rows.Next() {
		var a Aspect
		var kwJSON, sampleJSON string
		var isManualInt int
		if err := rows.Scan(&a.ID, &a.SessionID, &a.Name, &kwJSON, &sampleJSON, &a.UnitCount, &a.Status, &isManualInt); err != nil {
			return nil, err
		}
		_ = json.Unmarshal([]byte(kwJSON), &a.Keywords)
		_ = json.Unmarshal([]byte(sampleJSON), &a.SampleTexts)
		if a.Keywords == nil {
			a.Keywords = []string{}
		}
		if a.SampleTexts == nil {
			a.SampleTexts = []string{}
		}
		a.IsManual = isManualInt == 1
		out = append(out, a)
	}
	return out, rows.Err()
}

func (s *Store) ReplaceUnitPredictions(ctx context.Context, sessionID string, preds []UnitPrediction) error {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback() }()

	if _, err := tx.ExecContext(ctx, `DELETE FROM unit_predictions WHERE session_id = ?`, sessionID); err != nil {
		return err
	}
	stmt, err := tx.PrepareContext(ctx, `
		INSERT INTO unit_predictions (
			id, session_id, unit_id, source_row_number, unit_index, text, feedback_date,
			aspect_id, aspect_name, aspect_similarity, sentiment, confidence,
			prob_positive, prob_neutral, prob_negative
		) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
	`)
	if err != nil {
		return err
	}
	defer stmt.Close()

	for _, p := range preds {
		if _, err := stmt.ExecContext(ctx,
			p.ID, sessionID, p.UnitID, p.SourceRowNumber, p.UnitIndex, p.Text, p.FeedbackDate,
			p.AspectID, p.AspectName, p.AspectSimilarity, p.Sentiment, p.Confidence,
			p.ProbPositive, p.ProbNeutral, p.ProbNegative,
		); err != nil {
			return err
		}
	}
	return tx.Commit()
}

func (s *Store) GetUnitPredictions(ctx context.Context, sessionID string) ([]UnitPrediction, error) {
	rows, err := s.db.QueryContext(ctx, `
		SELECT id, session_id, unit_id, source_row_number, unit_index, text, feedback_date,
		       aspect_id, aspect_name, aspect_similarity, sentiment, confidence,
		       prob_positive, prob_neutral, prob_negative
		FROM unit_predictions WHERE session_id = ?
		ORDER BY source_row_number ASC, unit_index ASC
	`, sessionID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := []UnitPrediction{}
	for rows.Next() {
		var p UnitPrediction
		if err := rows.Scan(
			&p.ID, &p.SessionID, &p.UnitID, &p.SourceRowNumber, &p.UnitIndex, &p.Text, &p.FeedbackDate,
			&p.AspectID, &p.AspectName, &p.AspectSimilarity, &p.Sentiment, &p.Confidence,
			&p.ProbPositive, &p.ProbNeutral, &p.ProbNegative,
		); err != nil {
			return nil, err
		}
		out = append(out, p)
	}
	return out, rows.Err()
}
