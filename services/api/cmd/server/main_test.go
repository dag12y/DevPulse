package main

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestRetentionEndpointRejectsUnauthorizedRequests(t *testing.T) {
	for _, test := range []struct {
		secret string
		header string
	}{
		{"test-secret", ""},
		{"test-secret", "Bearer wrong-secret"},
		{"", "Bearer "},
	} {
		r := httptest.NewRequest(http.MethodGet, "/internal/retention", nil)
		r.Header.Set("Authorization", test.header)
		w := httptest.NewRecorder()
		retentionEndpoint(nil, test.secret).ServeHTTP(w, r)
		if w.Code != http.StatusUnauthorized || w.Header().Get("Cache-Control") != "no-store" {
			t.Fatalf("status=%d headers=%v", w.Code, w.Header())
		}
	}
}
