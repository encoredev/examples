// A webhook processor: it receives webhooks, verifies their signatures, and
// queues them on a Pub/Sub topic. Two subscriptions handle each one
// independently (fan-out): one stores every event, the other keeps the
// important ones as notifications.
//
//	POST /{{name}}/webhooks/{source}   receive a webhook from stripe, github or any other source
//	GET  /{{name}}/events              the 50 most recent events
//	GET  /{{name}}/events/{id}         one event
//	GET  /{{name}}/notifications       the 50 most recent important events
//	GET  /{{name}}/notifications/stats how many notifications there are of each event type
package main

import (
	"log"

	"framework.encore.dev/v2/api"
	encore "sdk.encore.dev/v2"
	"sdk.encore.dev/v2/storage/postgres"
)

// Service implements the webhook processor's endpoints and subscriptions.
type Service struct {
	db postgres.DatabaseRef
}

func newService() *Service {
	return &Service{db: db.Write()}
}

// svc is shared by the API server and the Pub/Sub subscriptions.
var svc = newService()

// API declares the service's endpoints. Encore reads it to document the
// service's API, and main serves it. Receive takes the request itself, since
// a webhook's signature covers its raw body.
var API = api.Service[*Service]{
	Routes: api.Routes[*Service]{
		"POST /{{name}}/webhooks/{source}":  {Handle: api.Raw((*Service).Receive)},
		"GET /{{name}}/events":              {Handle: api.NoReq((*Service).ListEvents)},
		"GET /{{name}}/events/{id}":         {Handle: api.Handler((*Service).GetEvent)},
		"GET /{{name}}/notifications":       {Handle: api.NoReq((*Service).ListNotifications)},
		"GET /{{name}}/notifications/stats": {Handle: api.NoReq((*Service).NotificationStats)},
	},
}

func main() {
	// Serve until Encore shuts the service down, tracing each request. This
	// also starts the subscriptions declared in events.go. On SIGTERM, the
	// requests in flight finish before Encore closes the database.
	if err := encore.Run(API.Bind(svc)); err != nil {
		log.Fatal(err)
	}
}
