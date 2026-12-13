package middleware

import (
	"net"
	"net/http"
	"strings"
	"sync"

	"github.com/nathanielBellamy/my_website/backend/go/auth"
	"github.com/rs/zerolog"
	"golang.org/x/time/rate"
)

// IPRateLimiter stores rate limiters for each IP.
type IPRateLimiter struct {
	ips   map[string]*rate.Limiter
	mu    *sync.RWMutex
	r     rate.Limit
	b     int
}

// NewIPRateLimiter creates a new rate limiter that allows 'r' events per second with a burst of 'b'.
func NewIPRateLimiter(r rate.Limit, b int) *IPRateLimiter {
	return &IPRateLimiter{
		ips:   make(map[string]*rate.Limiter),
		mu:    &sync.RWMutex{},
		r:     r,
		b:     b,
	}
}

// AddIP creates a new rate limiter for an IP if it doesn't exist.
func (i *IPRateLimiter) AddIP(ip string) *rate.Limiter {
	i.mu.Lock()
	defer i.mu.Unlock()

	if limiter, exists := i.ips[ip]; exists {
		return limiter
	}

	limiter := rate.NewLimiter(i.r, i.b)
	i.ips[ip] = limiter
	return limiter
}

// GetLimiter returns the rate limiter for the provided IP.
func (i *IPRateLimiter) GetLimiter(ip string) *rate.Limiter {
	i.mu.RLock()
	limiter, exists := i.ips[ip]

	if !exists {
		i.mu.RUnlock()
		return i.AddIP(ip)
	}

	i.mu.RUnlock()
	return limiter
}

func extractClientIP(r *http.Request) string {
	ip := auth.GetClientIpAddr(r)

	// Strip port if present (r.RemoteAddr is "IP:port").
	if host, _, err := net.SplitHostPort(ip); err == nil {
		ip = host
	}

	return ip
}

func isLoopbackIP(ip string) bool {
	parsed := net.ParseIP(ip)
	return parsed != nil && parsed.IsLoopback()
}

// RateLimitMiddleware is an HTTP middleware that applies rate limiting based on the client's IP address.
// Paths in exemptPrefixes bypass rate limiting (e.g. Grafana proxy which makes many internal requests).
// Loopback addresses (127.0.0.1, ::1) are always exempt — they cannot originate from the internet
// and must not be throttled during local development or CI test runs.
func RateLimitMiddleware(limiter *IPRateLimiter, log *zerolog.Logger, next http.Handler, exemptPrefixes ...string) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		for _, prefix := range exemptPrefixes {
			if strings.HasPrefix(r.URL.Path, prefix) {
				next.ServeHTTP(w, r)
				return
			}
		}

		ip := extractClientIP(r)
		if isLoopbackIP(ip) {
			log.Debug().Str("ip", ip).Str("path", r.URL.Path).Msg("Rate limiting skipped for loopback address")
			next.ServeHTTP(w, r)
			return
		}

		limiterForIP := limiter.GetLimiter(ip)

		if !limiterForIP.Allow() {
			log.Warn().
				Str("ip", ip).
				Str("method", r.Method).
				Str("path", r.URL.Path).
				Msg("Rate limit exceeded")
			w.Header().Set("Retry-After", "1")
			http.Error(w, "Too Many Requests", http.StatusTooManyRequests)
			return
		}

		next.ServeHTTP(w, r)
	})
}

// RateLimitPathsMiddleware applies a dedicated rate limiter only to requests whose path
// starts with one of targetPrefixes (for example, strict throttling on auth endpoints).
// Loopback addresses (127.0.0.1, ::1) are always exempt.
func RateLimitPathsMiddleware(limiter *IPRateLimiter, log *zerolog.Logger, next http.Handler, targetPrefixes ...string) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		matched := false
		for _, prefix := range targetPrefixes {
			if strings.HasPrefix(r.URL.Path, prefix) {
				matched = true
				break
			}
		}
		if !matched {
			next.ServeHTTP(w, r)
			return
		}

		ip := extractClientIP(r)
		if isLoopbackIP(ip) {
			log.Debug().Str("ip", ip).Str("path", r.URL.Path).Msg("Path rate limiting skipped for loopback address")
			next.ServeHTTP(w, r)
			return
		}

		limiterForIP := limiter.GetLimiter(ip)

		if !limiterForIP.Allow() {
			log.Warn().
				Str("ip", ip).
				Str("method", r.Method).
				Str("path", r.URL.Path).
				Msg("Path rate limit exceeded")
			w.Header().Set("Retry-After", "1")
			http.Error(w, "Too Many Requests", http.StatusTooManyRequests)
			return
		}

		next.ServeHTTP(w, r)
	})
}
