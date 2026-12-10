# {{name}}

An uptime monitor built from three Encore services, each in a different language,
and a React frontend:

| Service    | Language   | Does                                                                  |
| ---------- | ---------- | --------------------------------------------------------------------- |
| `site`     | TypeScript | Keeps the list of sites to monitor, in Postgres.                       |
| `monitor`  | Go         | Checks each site hourly, records the result, publishes status changes. |
| `notify`   | Python     | Subscribes to status changes and posts them to Slack.                  |
| `web`      | TypeScript | A Vite and React dashboard to add, check and remove sites, and see alerts. |

`monitor` reads the sites from `site` over HTTP, and publishes to the
`status-changes` Pub/Sub topic, which `notify` subscribes to. The `api`
gateway (`gateway/encore.gateway.json`) exposes all three services.

`web` is a static frontend (`web/encore.frontend.json`): Vite builds it to
files, and it calls the services through the `api` gateway with the typed client
Encore generates for it in `web/encore_gen/gateway/api.ts`. Encore gives it the
gateway's URL as `VITE_ENCORE_GATEWAY_URL_API`, and allows its origin in the
gateway's CORS policy.

## Run it

```bash
encore run
```

Open the dashboard at `http://web.localhost:4000`. `encore run` starts its Vite
dev server when you first open it.

## Try the API

```bash
# Monitor a site, and one that is down
curl -X POST http://api.localhost:4000/site/sites -d '{"url": "encore.dev"}'
curl -X POST http://api.localhost:4000/site/sites -d '{"url": "does-not-exist.invalid"}'

# Check every site now (the cron job does this hourly once deployed)
curl -X POST http://api.localhost:4000/monitor/check-all

# Each site's latest check
curl http://api.localhost:4000/monitor/status

# The alerts notify sent for sites that went down or came back up
curl http://api.localhost:4000/notify/alerts
```

## Slack

Without a webhook, locally or deployed, `notify` only logs and stores each
alert. To post to Slack, create an
[incoming webhook](https://api.slack.com/messaging/webhooks) and set it on
this machine:

```bash
encore secret set notify.SlackWebhookURL
```

For a deployed environment, add `--type`, such as `--type dev,prod`.

## Frontend

The frontend's tests run with `encore test`, along with the services'. After you
change a service's API, regenerate the frontend's client with `encore gen clients`
(`encore run` does it too).

## Endpoints

All endpoints are public once deployed: anyone with the environment's address can add,
remove and check sites. Add authentication before you rely on it.

| Method | Path                     | Service |
| ------ | ------------------------ | ------- |
| GET    | `/site/sites`            | site    |
| POST   | `/site/sites`            | site    |
| GET    | `/site/sites/{id}`       | site    |
| DELETE | `/site/sites/{id}`       | site    |
| POST   | `/monitor/check/{id}`    | monitor |
| POST   | `/monitor/check-all`     | monitor |
| GET    | `/monitor/status`        | monitor |
| GET    | `/notify/alerts`         | notify  |
| GET    | `/notify/docs`           | notify  |
