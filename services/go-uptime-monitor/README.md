# {{name}}

An uptime monitor. It keeps a list of websites in Postgres, checks whether each
one is up, and posts to Slack when a site goes down or comes back up.

- A cron job checks every site once an hour.
- Each check is recorded. When a site's status differs from its previous
  check, an event is published to the `{{kebab}}-transition` Pub/Sub topic.
- The `{{kebab}}-slack-notification` subscription posts the event to a Slack
  incoming webhook. Locally, without the webhook secret it logs the message instead, so
  the service runs without Slack.

A site counts as up when a `GET` for it answers within 10 seconds with a
status below 400. A URL without a scheme is checked over `https://`. At most
20 sites can be monitored.

## Routes

The endpoints are declared with Encore's Go API framework, in the `API` variable in
`main.go`, and Encore reads the service's API from there. A failed request answers with an error code and message, such as
`{"code": "not_found", "message": "no such site", "details": null}`.

```sh
# Monitor a site. It is checked right away.
curl -X POST {{name}}.localhost:4000/{{name}}/sites -d '{"url": "encore.dev"}'

# List, get and delete sites.
curl {{name}}.localhost:4000/{{name}}/sites
curl {{name}}.localhost:4000/{{name}}/sites/1
curl -X DELETE {{name}}.localhost:4000/{{name}}/sites/1

# Check one site now, or all of them (what the cron job does).
curl -X POST {{name}}.localhost:4000/{{name}}/sites/1/check
curl -X POST {{name}}.localhost:4000/{{name}}/check-all

# Each site's most recent check.
curl {{name}}.localhost:4000/{{name}}/status

# Check any URL once, without recording it. Leave out the scheme: it is checked over https.
curl {{name}}.localhost:4000/{{name}}/ping/encore.dev
```

## Slack

Create an [incoming webhook](https://api.slack.com/messaging/webhooks) and set
its URL as this service's `SlackWebhookURL` secret. `encore secret set` reads
the value from stdin and sets it for local development on this machine:

```sh
encore secret set --service {{name}} SlackWebhookURL
```

## Cron

The `{{kebab}}-check-all` job, in `check.go`, runs once an hour when deployed. Its `Path`
is the `POST /{{name}}/check-all` endpoint, `CheckAll`, which the `API` in `main.go`
declares. Cron jobs don't run on their schedule locally; run it yourself:

```sh
encore cron trigger {{kebab}}-check-all
```
