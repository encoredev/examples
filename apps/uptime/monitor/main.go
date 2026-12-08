// The monitor service checks whether each site is up, records every check,
// and publishes a StatusChange when a site goes down or comes back up.
//
//	POST /monitor/check/{id}  check one site now
//	POST /monitor/check-all   check every site (the cron job runs this hourly)
//	GET  /monitor/status      each site's most recent check
package main

import (
	"encoding/json"
	"errors"
	"log"
	"log/slog"
	"net/http"
	"os"

	encore "sdk.encore.dev/v2"
	"sdk.encore.dev/v2/env"
	"sdk.encore.dev/v2/shutdown"
)

func main() {
	slog.SetDefault(slog.New(env.NewLogHandler(&env.LogHandlerOptions{Name: "monitor"})))
	encore.Start()

	mux := http.NewServeMux()
	mux.HandleFunc("POST /monitor/check/{id}", checkOne)
	// The cron job's path, in check.go.
	mux.HandleFunc("POST /monitor/check-all", checkAll)
	mux.HandleFunc("GET /monitor/status", status)

	addr := listenAddr()
	slog.Info("listening", "addr", addr)
	srv := &http.Server{Addr: addr, Handler: mux}
	// On SIGTERM, Encore drains the server before it closes the database.
	shutdown.OnShutdown(srv.Shutdown)
	if err := srv.ListenAndServe(); !errors.Is(err, http.ErrServerClosed) {
		log.Fatal(err)
	}
	// Encore exits once the shutdown completes.
	select {}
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

// listenAddr is where to serve. Encore's local run supplies
// ENCORE_LISTEN_ADDR; run on its own, this falls back to PORT and then to 8080.
func listenAddr() string {
	if addr := os.Getenv("ENCORE_LISTEN_ADDR"); addr != "" {
		return addr
	}
	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}
	return ":" + port
}
