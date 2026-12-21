package main

import (
	"encoding/json"
	"log"
	"net/http"
	"strings"

	"github.com/resend/resend-go/v4"
	encore "sdk.encore.dev/v2"
	"sdk.encore.dev/v2/secrets"
)

// A sending key from https://resend.com/api-keys. Leave it unset to try the app offline.
var resendAPIKey = secrets.New[string]("ResendAPIKey")

func main() {
	var client *resend.Client
	if key := strings.TrimSpace(resendAPIKey.Value()); key != "" {
		client = resend.NewClient(key)
	}
	if err := encore.Run(routes(client)); err != nil {
		log.Fatal(err)
	}
}

func routes(client *resend.Client) http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /health", func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusNoContent)
	})

	// Only /health is public. The recipient and content never come from the caller.
	mux.HandleFunc("POST /send", func(w http.ResponseWriter, r *http.Request) {
		if client == nil {
			http.Error(w, "Set email.ResendAPIKey and restart the service", http.StatusServiceUnavailable)
			return
		}
		sent, err := client.Emails.SendWithContext(r.Context(), &resend.SendEmailRequest{
			From:    "Acme <onboarding@resend.dev>",
			To:      []string{"delivered@resend.dev"},
			Subject: "Hello from Go",
			Html:    "<strong>Your first email from Encore and Resend.</strong>",
		})
		if err != nil || sent == nil || sent.Id == "" {
			http.Error(w, "Email request failed", http.StatusBadGateway)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(map[string]string{"id": sent.Id})
	})
	return mux
}
