// The monitor service checks whether each site is up, records every check,
// and publishes a StatusChange when a site goes down or comes back up.
//
//	POST /monitor/check/{id}  check one site now
//	POST /monitor/check-all   check every site (the cron job runs this hourly)
//	GET  /monitor/status      each site's most recent check
package main

import (
	"encoding/json"
	"log/slog"
	"net/http"

	encore "sdk.encore.dev/v2"
	"sdk.encore.dev/v2/env"
)

func main() {
	slog.SetDefault(slog.New(env.NewLogHandler(&env.LogHandlerOptions{Name: "monitor"})))

	mux := http.NewServeMux()
	mux.HandleFunc("POST /monitor/check/{id}", checkOne)
	// The cron job's path, declared in check.go.
	mux.HandleFunc("POST "+checkAllJob.Path, checkAll)
	mux.HandleFunc("GET /monitor/status", status)

	// Serve until Encore shuts the service down, tracing each request. On
	// SIGTERM, the requests in flight finish before Encore closes the database.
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

// internalError logs err and answers 500 without revealing it.
func internalError(w http.ResponseWriter, r *http.Request, err error) {
	slog.ErrorContext(r.Context(), "request failed", "path", r.URL.Path, "err", err)
	writeError(w, http.StatusInternalServerError, "internal error")
}
