// A minimal Encore service: one HTTP route, built on the Go standard library.
package main

import (
	"fmt"
	"log"
	"net/http"

	encore "sdk.encore.dev/v2"
)

const service = "{{name}}"

func main() {
	mux := http.NewServeMux()
	mux.HandleFunc("/", func(w http.ResponseWriter, _ *http.Request) {
		fmt.Fprintf(w, "Hello from %s!\n", service)
	})

	// Serve until Encore shuts the service down, tracing each request. On
	// SIGTERM, the requests in flight finish first.
	if err := encore.Run(mux); err != nil {
		log.Fatal(err)
	}
}
