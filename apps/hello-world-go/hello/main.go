// The hello service greets you by name.
package main

import (
	"context"
	"log"

	"framework.encore.dev/v2/api"
	encore "sdk.encore.dev/v2"
)

// API declares the hello service's endpoints, exposed on the api gateway.
var API = api.Stateless{
	Expose: []string{"api"},
	Routes: api.StatelessRoutes{
		"GET /hello/{name}": {Handle: api.Func(Greet)},
	},
}

func main() {
	// Serve until Encore shuts the service down, tracing each request. On
	// SIGTERM, the requests in flight finish first.
	if err := encore.Run(API.Bind()); err != nil {
		log.Fatal(err)
	}
}

// GreetParams names who to greet.
type GreetParams struct {
	Name string `path:"name"`
}

// GreetResponse is the greeting.
type GreetResponse struct {
	Message string `json:"message"`
}

// Greet greets someone by name.
func Greet(ctx context.Context, p *GreetParams) (*GreetResponse, error) {
	return &GreetResponse{Message: "Hello, " + p.Name + "!"}, nil
}
