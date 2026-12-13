package auth

import (
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strings"
)

// hashedAssetPattern matches Angular production bundle filenames with an 8-character content hash
// (e.g. main-UHK6OIYF.js, styles-MKCV3F6S.css, chunk-HI2W7RYM.js).
var hashedAssetPattern = regexp.MustCompile(`-[A-Z0-9]{8}\.(js|css)$`)

// spaFileSystem is a custom file system that serves the index.html file
// for any path that does not have a file extension and does not correspond
// to an existing file.
type spaFileSystem struct {
	root      http.FileSystem
	indexPath string
}

// Open opens the file at the given path. If the file is not found, and the path
// does not have a file extension, it serves the configured index file.
func (fs *spaFileSystem) Open(name string) (http.File, error) {
	f, err := fs.root.Open(name)
	// If the file doesn't exist, and it's not a request for an asset (judged by file extension),
	// serve the index.html page.
	if os.IsNotExist(err) && filepath.Ext(name) == "" {
		return fs.root.Open(fs.indexPath)
	}
	return f, err
}

func cacheControlForPath(path string) string {
	ext := strings.ToLower(filepath.Ext(path))
	if ext == "" || ext == ".html" {
		return "no-cache"
	}
	if hashedAssetPattern.MatchString(path) {
		return "public, max-age=31536000, immutable"
	}
	return "public, max-age=3600"
}

type cacheHeaderResponseWriter struct {
	http.ResponseWriter
	cacheControl string
	wroteHeader  bool
}

func (w *cacheHeaderResponseWriter) Unwrap() http.ResponseWriter {
	return w.ResponseWriter
}

func (w *cacheHeaderResponseWriter) WriteHeader(statusCode int) {
	if !w.wroteHeader {
		w.wroteHeader = true
		if (statusCode == http.StatusOK || statusCode == http.StatusPartialContent || statusCode == http.StatusNotModified) && w.Header().Get("Cache-Control") == "" {
			w.Header().Set("Cache-Control", w.cacheControl)
		}
	}
	w.ResponseWriter.WriteHeader(statusCode)
}

func (w *cacheHeaderResponseWriter) Write(b []byte) (int, error) {
	if !w.wroteHeader {
		w.WriteHeader(http.StatusOK)
	}
	return w.ResponseWriter.Write(b)
}

// SpaHandler returns an http.Handler that serves a Single Page Application
// with appropriate Cache-Control headers for HTML, content-hashed bundles, and static media.
func SpaHandler(staticPath, indexPath string) http.Handler {
	fileServer := http.FileServer(&spaFileSystem{
		root:      http.Dir(staticPath),
		indexPath: indexPath,
	})

	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		cw := &cacheHeaderResponseWriter{
			ResponseWriter: w,
			cacheControl:   cacheControlForPath(r.URL.Path),
		}
		fileServer.ServeHTTP(cw, r)
	})
}
