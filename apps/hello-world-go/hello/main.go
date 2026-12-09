// The hello service greets you by name.
//
//	GET /hello/{name}  answers {"message": "Hello, <name>!"}
package main

import (
	"encoding/json"
	"log"
	"log/slog"
	"net/http"

	encore "sdk.encore.dev/v2"
)

func main() {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /hello/{name}", greet)

	// Serve until Encore shuts the service down, tracing each request. On
	// SIGTERM, the requests in flight finish first.
	if err := encore.Run(mux); err != nil {
		log.Fatal(err)
	}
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
