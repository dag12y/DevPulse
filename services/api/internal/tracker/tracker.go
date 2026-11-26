package tracker

import (
	"embed"
	"io/fs"
	"net/http"
	"os"
	"regexp"
	"strings"
)

var versionedPattern = regexp.MustCompile(`^/analytics-[A-Za-z0-9][A-Za-z0-9._-]*\.js$`)

//go:embed all:bundle
var bundle embed.FS

// Handler serves the production tracker bundle over HTTPS with cacheable,
// version-immutable URLs. It is public by design: the bundle contains no
// secrets, only the measurement code sites embed with a public tracking ID.
type Handler struct {
	files fs.FS
}

// New returns a Handler serving .js files from dir. An empty dir disables
// serving: TryServe always reports false so the API behaves as before.
func New(dir string) *Handler {
	if dir = strings.TrimSpace(dir); dir != "" {
		return &Handler{files: os.DirFS(dir)}
	}
	return &Handler{}
}

func NewEmbedded() *Handler {
	files, _ := fs.Sub(bundle, "bundle")
	return &Handler{files: files}
}

// HasBundle reports whether the handler has a tracker script to serve.
func (handler *Handler) HasBundle() bool {
	if handler.files == nil {
		return false
	}
	matches, _ := fs.Glob(handler.files, "analytics*.js")
	return len(matches) > 0
}

// TryServe serves GET/HEAD requests for /analytics.js (short cache) and
// /analytics-<version>.js (immutable long cache). It reports whether the
// request path belongs to the tracker, even when the file is missing.
func (handler *Handler) TryServe(w http.ResponseWriter, r *http.Request) bool {
	if handler == nil || handler.files == nil {
		return false
	}
	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		return false
	}
	path := r.URL.Path
	if path != "/analytics.js" && !versionedPattern.MatchString(path) {
		return false
	}

	immutable := path != "/analytics.js"
	data, err := fs.ReadFile(handler.files, strings.TrimPrefix(path, "/"))
	if err != nil {
		http.Error(w, "tracker bundle not found", http.StatusNotFound)
		return true
	}

	w.Header().Set("Content-Type", "application/javascript; charset=utf-8")
	// The bundle is same-origin safe to load cross-site via <script>.
	w.Header().Set("Access-Control-Allow-Origin", "*")
	w.Header().Set("Cross-Origin-Resource-Policy", "cross-origin")
	if immutable {
		w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
	} else {
		w.Header().Set("Cache-Control", "public, max-age=3600")
	}
	w.WriteHeader(http.StatusOK)
	if r.Method == http.MethodGet {
		_, _ = w.Write(data)
	}
	return true
}
