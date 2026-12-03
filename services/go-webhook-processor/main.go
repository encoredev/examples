// A webhook processor: it receives webhooks, verifies their signatures, and
// queues them on a Pub/Sub topic. Two subscriptions handle each one
// independently (fan-out): one stores every event, the other keeps the
// important ones as notifications.
//
//	POST /{{name}}/webhooks/{source}   receive a webhook from stripe, github or any other source
//	GET  /{{name}}/events              the 50 most recent events
//	GET  /{{name}}/events/{id}         one event
//	GET  /{{name}}/notifications       the 50 most recent important events
//	GET  /{{name}}/notifications/stats how many notifications there are of each event type
package main

import (
	"encoding/json"
	"log/slog"
	"net/http"

	encore "sdk.encore.dev/v2"
	"sdk.encore.dev/v2/env"
)

const service = "{{name}}"

func main() {
	slog.SetDefault(slog.New(env.NewLogHandler(&env.LogHandlerOptions{Name: service})))

	mux := http.NewServeMux()
	prefix := "/" + service
	mux.HandleFunc("POST "+prefix+"/webhooks/{source}", receive)
	mux.HandleFunc("GET "+prefix+"/events", listEvents)
	mux.HandleFunc("GET "+prefix+"/events/{id}", getEvent)
	mux.HandleFunc("GET "+prefix+"/notifications", listNotifications)
	mux.HandleFunc("GET "+prefix+"/notifications/stats", notificationStats)

	// Serve until Encore shuts the service down, tracing each request. This
	// also starts the subscriptions declared in events.go. On SIGTERM, the
	// requests in flight finish before Encore closes the database.
	encore.Run(mux)
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	if err := json.NewEncoder(w).Encode(v); err != nil {
		slog.Error("writing response", "err", err)
	}
}

func writeError(w http.ResponseWriter, status int, msg string) {
	writeJSON(w, status, map[string]string{"error": msg})
}
