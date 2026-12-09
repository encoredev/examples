// A minimal Encore service: one endpoint that greets you by name.
package main

import (
	"context"
	"log"

	"framework.encore.dev/v2/api"
	encore "sdk.encore.dev/v2"
)

// API declares the service's endpoints. Encore reads them from here, so add
// your own routes to it, under /{{name}}.
var API = api.Stateless{
	Routes: api.StatelessRoutes{
		"GET /{{name}}/hello/{name}": {Handle: api.Func(Greet)},
	},
}

func main() {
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
