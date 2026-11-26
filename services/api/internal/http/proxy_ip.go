package http

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"net"
	"net/http"
)

// TrustedProxyIP restores the dashboard caller's IP when an edge proxy
// overwrites X-Real-IP on the server-to-server request.
func TrustedProxyIP(secret string) func(http.Handler) http.Handler {
	key := []byte(secret)
	return func(next http.Handler) http.Handler {
		if len(key) == 0 {
			return next
		}
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			ip := r.Header.Get("X-DevPulse-Client-IP")
			signature, err := hex.DecodeString(r.Header.Get("X-DevPulse-Proxy-Signature"))
			if err == nil && net.ParseIP(ip) != nil {
				mac := hmac.New(sha256.New, key)
				_, _ = mac.Write([]byte(ip))
				if hmac.Equal(signature, mac.Sum(nil)) {
					r.Header.Set("X-Real-IP", ip)
				}
			}
			next.ServeHTTP(w, r)
		})
	}
}
