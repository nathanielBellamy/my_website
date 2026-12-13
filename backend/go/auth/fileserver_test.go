package auth

import (
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
)

func TestSpaHandler_CacheControlHeaders(t *testing.T) {
	dir := t.TempDir()

	files := map[string]string{
		"index.html":                               "<!doctype html><html></html>",
		"main-UHK6OIYF.js":                         "console.log('main');",
		"styles-MKCV3F6S.css":                      "body {}",
		"favicon.svg":                              "<svg></svg>",
		"media/gofpsynth/fuzz-buck-preview.webp":   "webpdata",
	}

	for rel, content := range files {
		full := filepath.Join(dir, rel)
		if err := os.MkdirAll(filepath.Dir(full), 0750); err != nil {
			t.Fatalf("failed to create parent dir for %s: %v", rel, err)
		}
		if err := os.WriteFile(full, []byte(content), 0600); err != nil {
			t.Fatalf("failed to write test file %s: %v", rel, err)
		}
	}

	handler := SpaHandler(dir, "index.html")

	tests := []struct {
		name             string
		path             string
		wantStatus       int
		wantCacheControl string
	}{
		{
			name:             "root index html uses no-cache",
			path:             "/",
			wantStatus:       http.StatusOK,
			wantCacheControl: "no-cache",
		},
		{
			name:             "SPA client route falls back to index with no-cache",
			path:             "/gofpsynth",
			wantStatus:       http.StatusOK,
			wantCacheControl: "no-cache",
		},
		{
			name:             "content-hashed js chunk is cached immutably",
			path:             "/main-UHK6OIYF.js",
			wantStatus:       http.StatusOK,
			wantCacheControl: "public, max-age=31536000, immutable",
		},
		{
			name:             "content-hashed css bundle is cached immutably",
			path:             "/styles-MKCV3F6S.css",
			wantStatus:       http.StatusOK,
			wantCacheControl: "public, max-age=31536000, immutable",
		},
		{
			name:             "static webp image gets 1-hour cache",
			path:             "/media/gofpsynth/fuzz-buck-preview.webp",
			wantStatus:       http.StatusOK,
			wantCacheControl: "public, max-age=3600",
		},
		{
			name:             "static svg asset gets 1-hour cache",
			path:             "/favicon.svg",
			wantStatus:       http.StatusOK,
			wantCacheControl: "public, max-age=3600",
		},
		{
			name:             "missing asset returns 404 without cache header",
			path:             "/media/gofpsynth/missing.webp",
			wantStatus:       http.StatusNotFound,
			wantCacheControl: "",
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			req := httptest.NewRequest(http.MethodGet, tc.path, nil)
			rr := httptest.NewRecorder()
			handler.ServeHTTP(rr, req)

			if rr.Code != tc.wantStatus {
				t.Fatalf("GET %s: expected status %d, got %d", tc.path, tc.wantStatus, rr.Code)
			}
			if got := rr.Header().Get("Cache-Control"); got != tc.wantCacheControl {
				t.Errorf("GET %s: expected Cache-Control %q, got %q", tc.path, tc.wantCacheControl, got)
			}
		})
	}
}
