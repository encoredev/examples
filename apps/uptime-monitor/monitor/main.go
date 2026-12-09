// The monitor service checks whether each site is up, records every check,
// and publishes a StatusChange when a site goes down or comes back up.
package main

import (
	"log"

	"framework.encore.dev/v2/api"
	encore "sdk.encore.dev/v2"
	"sdk.encore.dev/v2/storage/postgres"
)

// API declares the monitor service's endpoints, all exposed on the api
// gateway. Encore reads them from here.
var API = api.Service[*Service]{
	Expose: []string{"api"},
	Routes: api.Routes[*Service]{
		"POST /monitor/check/{id}": {Handle: api.Handler((*Service).Check)},
		// The path of checkAllJob, declared in check.go.
		"POST /monitor/check-all": {Handle: api.NoReq((*Service).CheckAll)},
		"GET /monitor/status":     {Handle: api.NoReq((*Service).Status)},
	},
}

// Service checks sites and records the results in its database.
type Service struct {
	db postgres.DatabaseRef
}

func main() {
	svc := &Service{db: db.Write()}

	// Serve until Encore shuts the service down, tracing each request. On
	// SIGTERM, the requests in flight finish before Encore closes the database.
	if err := encore.Run(API.Bind(svc)); err != nil {
		log.Fatal(err)
	}
}
