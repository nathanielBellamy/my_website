package db

import (
	"context"
	"io"
	"net"
	"sync/atomic"
	"testing"
	"time"

	"github.com/go-pg/pg/v10"
	"github.com/nathanielBellamy/my_website/backend/go/config"
)

type eofConn struct{}

func (eofConn) Read([]byte) (int, error)         { return 0, io.EOF }
func (eofConn) Write(b []byte) (int, error)      { return len(b), nil }
func (eofConn) Close() error                     { return nil }
func (eofConn) LocalAddr() net.Addr              { return &net.TCPAddr{} }
func (eofConn) RemoteAddr() net.Addr             { return &net.TCPAddr{} }
func (eofConn) SetDeadline(time.Time) error      { return nil }
func (eofConn) SetReadDeadline(time.Time) error  { return nil }
func (eofConn) SetWriteDeadline(time.Time) error { return nil }

func TestNewDBOptions_PoolAndRetrySettings(t *testing.T) {
	t.Parallel()

	cfg := &config.Config{
		Db: config.Db{
			Url: "postgres://user:pass@localhost:5432/testdb?sslmode=disable",
		},
	}

	opt, err := NewDBOptions(cfg)
	if err != nil {
		t.Fatalf("NewDBOptions returned unexpected error: %v", err)
	}

	if opt.MinIdleConns != 0 {
		t.Errorf("MinIdleConns = %d; want 0 (unauthenticated idle conns time out in Postgres)", opt.MinIdleConns)
	}
	if opt.PoolSize != dbPoolSize {
		t.Errorf("PoolSize = %d; want %d", opt.PoolSize, dbPoolSize)
	}
	if opt.IdleTimeout != dbIdleTimeout {
		t.Errorf("IdleTimeout = %v; want %v", opt.IdleTimeout, dbIdleTimeout)
	}
	if opt.MaxConnAge != dbMaxConnAge {
		t.Errorf("MaxConnAge = %v; want %v", opt.MaxConnAge, dbMaxConnAge)
	}
	if opt.IdleCheckFrequency != dbIdleCheckFrequency {
		t.Errorf("IdleCheckFrequency = %v; want %v", opt.IdleCheckFrequency, dbIdleCheckFrequency)
	}
	if opt.ReadTimeout != dbReadTimeout {
		t.Errorf("ReadTimeout = %v; want %v", opt.ReadTimeout, dbReadTimeout)
	}
	if opt.WriteTimeout != dbWriteTimeout {
		t.Errorf("WriteTimeout = %v; want %v", opt.WriteTimeout, dbWriteTimeout)
	}
	if opt.DialTimeout != dbDialTimeout {
		t.Errorf("DialTimeout = %v; want %v", opt.DialTimeout, dbDialTimeout)
	}
	if opt.MaxRetries != dbMaxRetries {
		t.Errorf("MaxRetries = %d; want %d", opt.MaxRetries, dbMaxRetries)
	}
	if opt.MinRetryBackoff != dbMinRetryBackoff {
		t.Errorf("MinRetryBackoff = %v; want %v", opt.MinRetryBackoff, dbMinRetryBackoff)
	}
	if opt.MaxRetryBackoff != dbMaxRetryBackoff {
		t.Errorf("MaxRetryBackoff = %v; want %v", opt.MaxRetryBackoff, dbMaxRetryBackoff)
	}
	if opt.Dialer == nil {
		t.Error("expected custom Dialer with TCP keepalive, got nil")
	}
}

func TestNewDBOptions_InvalidURL(t *testing.T) {
	t.Parallel()

	tests := []struct {
		name string
		url  string
	}{
		{name: "empty URL", url: ""},
		{name: "unsupported scheme", url: "mysql://user:pass@localhost:3306/testdb"},
		{name: "missing database name", url: "postgres://user:pass@localhost:5432/"},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			t.Parallel()

			cfg := &config.Config{Db: config.Db{Url: tt.url}}
			if _, err := NewDBOptions(cfg); err == nil {
				t.Errorf("NewDBOptions(%q): expected error, got nil", tt.url)
			}
			if _, err := NewDBClient(cfg); err == nil {
				t.Errorf("NewDBClient(%q): expected error, got nil", tt.url)
			}
		})
	}
}

func TestNewDBClient_DoesNotPreDialIdleConnsOnStartup(t *testing.T) {
	t.Parallel()

	cfg := &config.Config{
		Db: config.Db{
			Url: "postgres://user:pass@127.0.0.1:1/testdb?sslmode=disable",
		},
	}

	opt, err := NewDBOptions(cfg)
	if err != nil {
		t.Fatalf("NewDBOptions returned unexpected error: %v", err)
	}

	var dialCount atomic.Int32
	opt.Dialer = func(_ context.Context, _, _ string) (net.Conn, error) {
		dialCount.Add(1)
		return eofConn{}, nil
	}

	client := pg.Connect(opt)
	t.Cleanup(func() {
		_ = client.Close()
	})

	if got := dialCount.Load(); got != 0 {
		t.Errorf("startup dialCount = %d; want 0", got)
	}
	stats := client.PoolStats()
	if stats.TotalConns != 0 || stats.IdleConns != 0 {
		t.Errorf("expected empty pool on startup, got TotalConns=%d IdleConns=%d", stats.TotalConns, stats.IdleConns)
	}
}

func TestNewDBOptions_RetriesOnEOF(t *testing.T) {
	t.Parallel()

	cfg := &config.Config{
		Db: config.Db{
			Url: "postgres://user:pass@127.0.0.1:1/testdb?sslmode=disable",
		},
	}

	opt, err := NewDBOptions(cfg)
	if err != nil {
		t.Fatalf("NewDBOptions returned unexpected error: %v", err)
	}

	var dialCount atomic.Int32
	opt.Dialer = func(_ context.Context, _, _ string) (net.Conn, error) {
		dialCount.Add(1)
		return eofConn{}, nil
	}

	client := pg.Connect(opt)
	t.Cleanup(func() {
		_ = client.Close()
	})

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	if err := client.Ping(ctx); err == nil {
		t.Fatal("expected Ping to fail against closed mock peer, got nil")
	}

	wantAttempts := int32(dbMaxRetries + 1)
	if got := dialCount.Load(); got != wantAttempts {
		t.Errorf("dial attempts on EOF = %d; want %d (1 initial + %d retries)", got, wantAttempts, dbMaxRetries)
	}
}
