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
	"log"
	"net/http"
	"time"

	"framework.encore.dev/v2/api"
	encore "sdk.encore.dev/v2"
	"sdk.encore.dev/v2/storage/postgres"
)

// Service implements the uptime monitor's endpoints.
type Service struct {
	db postgres.DatabaseRef
	// httpClient pings the sites. It gives up on a site that takes longer
	// than 10 seconds to answer.
	httpClient *http.Client
}

func newService() *Service {
	return &Service{
		db:         db.Write(),
		httpClient: &http.Client{Timeout: 10 * time.Second},
	}
}

// API declares the service's endpoints. Encore reads it to document the
// service's API, and main serves it.
var API = api.Service[*Service]{
	Routes: api.Routes[*Service]{
		"GET /{{name}}/sites":             {Handle: api.NoReq((*Service).ListSites)},
		"POST /{{name}}/sites":            {Handle: api.Handler((*Service).AddSite)},
		"GET /{{name}}/sites/{id}":        {Handle: api.Handler((*Service).GetSite)},
		"DELETE /{{name}}/sites/{id}":     {Handle: api.NoResp((*Service).DeleteSite)},
		"POST /{{name}}/sites/{id}/check": {Handle: api.Handler((*Service).CheckSite)},
		"POST /{{name}}/check-all":        {Handle: api.NoReq((*Service).CheckAll)},
		"GET /{{name}}/status":            {Handle: api.NoReq((*Service).Status)},
		"GET /{{name}}/ping/{*url}":       {Handle: api.Handler((*Service).Ping)},
	},
}

func main() {
	// Serve until Encore shuts the service down, tracing each request. This
	// also starts the Pub/Sub subscription that notifies Slack. On SIGTERM,
	// the requests in flight finish before Encore closes the database.
	if err := encore.Run(API.Bind(newService())); err != nil {
		log.Fatal(err)
	}
}
