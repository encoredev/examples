// An uptime monitor: it keeps a list of websites, checks whether each is up,
// and posts to Slack when one goes down or comes back up.
//
//	GET    /{{name}}/sites            list the monitored sites
//	POST   /{{name}}/sites            monitor a site, from {"url": "..."}
//	GET    /{{name}}/sites/{id}       get one site
//	DELETE /{{name}}/sites/{id}       stop monitoring a site
//	POST   /{{name}}/sites/{id}/check check one site now
//	POST   /{{name}}/check-all        check every site (the cron job runs this hourly)
//	GET    /{{name}}/status           each site's most recent check
//	GET    /{{name}}/ping/{url...}    check any URL once, without recording it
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
	mux.HandleFunc("GET "+prefix+"/sites", listSites)
	mux.HandleFunc("POST "+prefix+"/sites", addSite)
	mux.HandleFunc("GET "+prefix+"/sites/{id}", getSite)
	mux.HandleFunc("DELETE "+prefix+"/sites/{id}", deleteSite)
	mux.HandleFunc("POST "+prefix+"/sites/{id}/check", checkSite)
	// The cron job's path, declared in check.go.
	mux.HandleFunc("POST "+checkAllJob.Path, checkAll)
	mux.HandleFunc("GET "+prefix+"/status", status)
	mux.HandleFunc("GET "+prefix+"/ping/{url...}", pingURL)

	// Serve until Encore shuts the service down, tracing each request. This
	// also starts the Pub/Sub subscription that notifies Slack. On SIGTERM,
	// the requests in flight finish before Encore closes the database.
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
