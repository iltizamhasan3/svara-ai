package db

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"database/sql"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"fmt"
	"time"

	"github.com/google/uuid"
)

type User struct {
	ID             string `json:"id"`
	Provider       string `json:"provider"`
	ProviderUserID string `json:"-"`
	Email          string `json:"email"`
	Name           string `json:"name"`
	AvatarURL      string `json:"avatar_url"`
	CreatedAt      string `json:"created_at"`
	UpdatedAt      string `json:"updated_at"`
}

func hashAuthToken(raw string) string {
	sum := sha256.Sum256([]byte(raw))
	return hex.EncodeToString(sum[:])
}

func generateSecureToken(numBytes int) (string, error) {
	buf := make([]byte, numBytes)
	if _, err := rand.Read(buf); err != nil {
		return "", err
	}
	return base64.RawURLEncoding.EncodeToString(buf), nil
}

func (s *Store) UpsertOAuthUser(
	ctx context.Context,
	provider string,
	providerUserID string,
	email string,
	name string,
	avatarURL string,
) (User, error) {
	now := nowISO()
	var existing User
	err := s.db.QueryRowContext(ctx, `
		SELECT id, provider, provider_user_id, email, name, avatar_url, created_at, updated_at
		FROM users
		WHERE provider = ? AND provider_user_id = ?`,
		provider, providerUserID,
	).Scan(
		&existing.ID,
		&existing.Provider,
		&existing.ProviderUserID,
		&existing.Email,
		&existing.Name,
		&existing.AvatarURL,
		&existing.CreatedAt,
		&existing.UpdatedAt,
	)
	if err == nil {
		if _, err := s.db.ExecContext(ctx, `
			UPDATE users SET email = ?, name = ?, avatar_url = ?, updated_at = ?
			WHERE id = ?`,
			email, name, avatarURL, now, existing.ID,
		); err != nil {
			return User{}, fmt.Errorf("gagal memperbarui user: %w", err)
		}
		existing.Email = email
		existing.Name = name
		existing.AvatarURL = avatarURL
		existing.UpdatedAt = now
		return existing, nil
	}
	if !errors.Is(err, sql.ErrNoRows) {
		return User{}, fmt.Errorf("gagal membaca user: %w", err)
	}

	u := User{
		ID:             uuid.NewString(),
		Provider:       provider,
		ProviderUserID: providerUserID,
		Email:          email,
		Name:           name,
		AvatarURL:      avatarURL,
		CreatedAt:      now,
		UpdatedAt:      now,
	}
	if _, err := s.db.ExecContext(ctx, `
		INSERT INTO users (id, provider, provider_user_id, email, name, avatar_url, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
		u.ID, u.Provider, u.ProviderUserID, u.Email, u.Name, u.AvatarURL, u.CreatedAt, u.UpdatedAt,
	); err != nil {
		return User{}, fmt.Errorf("gagal menyimpan user baru: %w", err)
	}
	return u, nil
}

func (s *Store) CreateAuthSession(ctx context.Context, userID string, ttl time.Duration) (string, time.Time, error) {
	rawToken, err := generateSecureToken(32)
	if err != nil {
		return "", time.Time{}, fmt.Errorf("gagal membuat token sesi: %w", err)
	}
	expiresAt := time.Now().UTC().Add(ttl)
	now := nowISO()
	tokenHash := hashAuthToken(rawToken)
	if _, err := s.db.ExecContext(ctx, `
		INSERT INTO auth_sessions (token_hash, user_id, expires_at, created_at)
		VALUES (?, ?, ?, ?)`,
		tokenHash, userID, expiresAt.Format(time.RFC3339), now,
	); err != nil {
		return "", time.Time{}, fmt.Errorf("gagal menyimpan sesi login: %w", err)
	}
	return rawToken, expiresAt, nil
}

func (s *Store) GetUserByAuthToken(ctx context.Context, rawToken string) (*User, error) {
	if rawToken == "" {
		return nil, ErrNotFound
	}
	tokenHash := hashAuthToken(rawToken)
	var u User
	var expiresRaw string
	err := s.db.QueryRowContext(ctx, `
		SELECT u.id, u.provider, u.provider_user_id, u.email, u.name, u.avatar_url, u.created_at, u.updated_at, a.expires_at
		FROM auth_sessions a
		JOIN users u ON u.id = a.user_id
		WHERE a.token_hash = ?`,
		tokenHash,
	).Scan(
		&u.ID,
		&u.Provider,
		&u.ProviderUserID,
		&u.Email,
		&u.Name,
		&u.AvatarURL,
		&u.CreatedAt,
		&u.UpdatedAt,
		&expiresRaw,
	)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	exp, parseErr := time.Parse(time.RFC3339, expiresRaw)
	if parseErr != nil || time.Now().UTC().After(exp) {
		_, _ = s.db.ExecContext(ctx, `DELETE FROM auth_sessions WHERE token_hash = ?`, tokenHash)
		return nil, ErrNotFound
	}
	return &u, nil
}

func (s *Store) DeleteAuthSession(ctx context.Context, rawToken string) error {
	if rawToken == "" {
		return nil
	}
	_, err := s.db.ExecContext(ctx, `DELETE FROM auth_sessions WHERE token_hash = ?`, hashAuthToken(rawToken))
	return err
}
