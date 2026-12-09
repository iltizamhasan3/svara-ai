package handler

import (
	"net"
	"net/http"
	"strings"
	"sync"
	"time"
)

// securityHeadersMiddleware attaches defensive HTTP headers to every response.
func securityHeadersMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h := w.Header()
		h.Set("X-Content-Type-Options", "nosniff")
		h.Set("X-Frame-Options", "DENY")
		h.Set("Referrer-Policy", "strict-origin-when-cross-origin")
		h.Set("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
		h.Set("Cross-Origin-Opener-Policy", "same-origin")
		next.ServeHTTP(w, r)
	})
}

func safeHeaderFilename(name string) string {
	clean := strings.Map(func(r rune) rune {
		if (r >= 'a' && r <= 'z') || (r >= 'A' && r <= 'Z') || (r >= '0' && r <= '9') || r == '.' || r == '_' || r == '-' {
			return r
		}
		return '_'
	}, strings.TrimSpace(name))
	if clean == "" {
		return "download"
	}
	return clean
}

type ipBucket struct {
	tokens   float64
	lastSeen time.Time
}

// ipRateLimiter implements a lightweight per-IP token bucket with stale-entry eviction.
type ipRateLimiter struct {
	mu          sync.Mutex
	buckets     map[string]*ipBucket
	ratePerSec  float64
	burst       float64
	lastCleanup time.Time
}

func newIPRateLimiter(reqPerMin float64, burst int) *ipRateLimiter {
	return &ipRateLimiter{
		buckets:     make(map[string]*ipBucket),
		ratePerSec:  reqPerMin / 60.0,
		burst:       float64(burst),
		lastCleanup: time.Now(),
	}
}

func clientIP(r *http.Request) string {
	if xff := strings.TrimSpace(r.Header.Get("X-Forwarded-For")); xff != "" {
		forwarded := strings.Split(xff, ",")
		// Caddy appends the connecting peer to X-Forwarded-For.
		candidate := strings.TrimSpace(forwarded[len(forwarded)-1])
		if ip := net.ParseIP(candidate); ip != nil {
			return ip.String()
		}
	}
	host, _, err := net.SplitHostPort(strings.TrimSpace(r.RemoteAddr))
	if err == nil {
		if ip := net.ParseIP(host); ip != nil {
			return ip.String()
		}
	}
	if ip := net.ParseIP(strings.TrimSpace(r.RemoteAddr)); ip != nil {
		return ip.String()
	}
	return strings.TrimSpace(r.RemoteAddr)
}

func (rl *ipRateLimiter) allow(ip string) bool {
	now := time.Now()
	rl.mu.Lock()
	defer rl.mu.Unlock()

	if now.Sub(rl.lastCleanup) > 5*time.Minute {
		for k, b := range rl.buckets {
			if now.Sub(b.lastSeen) > 10*time.Minute {
				delete(rl.buckets, k)
			}
		}
		rl.lastCleanup = now
	}

	b, ok := rl.buckets[ip]
	if !ok {
		rl.buckets[ip] = &ipBucket{tokens: rl.burst - 1, lastSeen: now}
		return true
	}

	elapsed := now.Sub(b.lastSeen).Seconds()
	b.lastSeen = now
	b.tokens += elapsed * rl.ratePerSec
	if b.tokens > rl.burst {
		b.tokens = rl.burst
	}
	if b.tokens < 1 {
		return false
	}
	b.tokens -= 1
	return true
}

func (rl *ipRateLimiter) middleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !rl.allow(clientIP(r)) {
			w.Header().Set("Retry-After", "10")
			writeError(w, http.StatusTooManyRequests, "Terlalu banyak permintaan. Silakan tunggu beberapa detik lalu coba lagi.")
			return
		}
		next.ServeHTTP(w, r)
	})
}
