package main

import (
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/resend/resend-go/v4"
)

type transport func(*http.Request) (*http.Response, error)

func (fn transport) RoundTrip(req *http.Request) (*http.Response, error) {
	return fn(req)
}

func TestNoKey(t *testing.T) {
	app := routes(nil)
	for _, test := range []struct {
		method, path string
		want         int
	}{
		{"GET", "/health", 204},
		{"GET", "/send", 405},
		{"POST", "/send", 503},
	} {
		w := httptest.NewRecorder()
		app.ServeHTTP(w, httptest.NewRequest(test.method, test.path, nil))
		if w.Code != test.want {
			t.Errorf("%s %s returned %d, want %d", test.method, test.path, w.Code, test.want)
		}
	}
}

func TestSend(t *testing.T) {
	for _, test := range []struct {
		status   int
		response string
		wantCode int
		wantBody string
	}{
		{200, `{"id":"test-id"}`, 200, `{"id":"test-id"}`},
		{403, `{"name":"invalid_api_key","message":"private details"}`, 502, "Email request failed"},
	} {
		client := resend.NewCustomClient(&http.Client{Transport: transport(func(r *http.Request) (*http.Response, error) {
			defer r.Body.Close()
			var msg resend.SendEmailRequest
			if err := json.NewDecoder(r.Body).Decode(&msg); err != nil {
				t.Fatal(err)
			}
			if len(msg.To) != 1 || msg.To[0] != "delivered@resend.dev" || msg.Subject != "Hello from Go" {
				t.Fatalf("unexpected message: %+v", msg)
			}
			return &http.Response{StatusCode: test.status, Body: io.NopCloser(strings.NewReader(test.response))}, nil
		})}, "test-key")
		w := httptest.NewRecorder()
		body := strings.NewReader(`{"to":"ignored@example.com","subject":"ignored"}`)
		routes(client).ServeHTTP(w, httptest.NewRequest("POST", "/send", body))
		if w.Code != test.wantCode || strings.TrimSpace(w.Body.String()) != test.wantBody {
			t.Errorf("upstream %d returned %d %q", test.status, w.Code, w.Body.String())
		}
	}
}
