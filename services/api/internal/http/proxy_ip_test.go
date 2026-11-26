package http

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestTrustedProxyIPRequiresMatchingSignature(t *testing.T) {
	const secret = "test-secret"
	const proxyIP = "203.0.113.2"
	const callerIP = "192.0.2.10"
	mac := hmac.New(sha256.New, []byte(secret))
	_, _ = mac.Write([]byte(callerIP))
	signature := hex.EncodeToString(mac.Sum(nil))
	for _, test := range []struct{ ip, signature, want string }{
		{callerIP, signature, callerIP},
		{callerIP, "", proxyIP},
		{"192.0.2.11", signature, proxyIP},
	} {
		r := httptest.NewRequest(http.MethodGet, "/", nil)
		r.Header.Set("X-Real-IP", proxyIP)
		r.Header.Set("X-DevPulse-Client-IP", test.ip)
		r.Header.Set("X-DevPulse-Proxy-Signature", test.signature)
		var got string
		TrustedProxyIP(secret)(http.HandlerFunc(func(_ http.ResponseWriter, req *http.Request) {
			got = req.Header.Get("X-Real-IP")
		})).ServeHTTP(httptest.NewRecorder(), r)
		if got != test.want {
			t.Errorf("got %q, want %q", got, test.want)
		}
	}
}
