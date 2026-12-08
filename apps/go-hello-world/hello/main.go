// The hello service greets you by name.
//
//	GET /hello/{name}  answers {"message": "Hello, <name>!"}
package main

import (
	"encoding/json"
	"log/slog"
	"net/http"

	encore "sdk.encore.dev/v2"
	"sdk.encore.dev/v2/env"
)

func main() {
	slog.SetDefault(slog.New(env.NewLogHandler(&env.LogHandlerOptions{Name: "hello"})))

	mux := http.NewServeMux()
	mux.HandleFunc("GET /hello/{name}", greet)

	// Serve until Encore shuts the service down, tracing each request. On
	// SIGTERM, the requests in flight finish first.
	encore.Run(mux)
}

func greet(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	err := json.NewEncoder(w).Encode(map[string]string{
		"message": "Hello, " + r.PathValue("name") + "!",
	})
	if err != nil {
		slog.ErrorContext(r.Context(), "writing response", "err", err)
	}
}
