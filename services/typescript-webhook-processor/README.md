# {{name}}

This TypeScript service runs on Bun. It accepts webhooks, checks signatures for Stripe
and GitHub when configured, and queues each event on a Pub/Sub topic. Two subscriptions
process each message independently in the background.

- `{{kebab}}-process-events` stores every event in Postgres.
- `{{kebab}}-notify-important` stores the important ones (payments, failed invoices, cancelled
  subscriptions, pushes, pull requests, releases) as notifications.

The receiving route answers as soon as the webhook is queued. A failed insert is retried
by Pub/Sub. A unique message ID in each table makes a repeated delivery of the same
message safe. Two separate HTTP requests publish two different messages. To deduplicate
retries from the sender, also check a stable event ID from that sender.

## Test retries locally

Run the [service tests](events.test.ts) from your app.

```bash
encore test --services {{name}}
```

Each test gets its own Postgres database. The [testing helpers](https://encore.dev/docs/ts/develop/testing)
record published messages so the tests can call `deliver()` to run a subscription.
The tests cover a failed insert followed by a retry, a lost acknowledgement after
a commit and two distinct requests with the same body. Start the app with `encore run`
to try automatic delivery with the requests below.

## Signing secrets

Set the signing secret of each sender whose signatures should be checked. `encore secret set`
reads the value from stdin and sets it for this machine; restart `encore run` to pick it up:

```bash
encore secret set --service {{name}} WebhookSecretStripe   # the endpoint's "whsec_..." secret from Stripe
encore secret set --service {{name}} WebhookSecretGitHub   # the secret entered in the GitHub webhook settings
```

- **Stripe**: the `Stripe-Signature` header (`t=<timestamp>,v1=<signature>`) is the
  HMAC-SHA256 of `<timestamp>.<body>`, and must be less than five minutes old.
- **GitHub**: the `X-Hub-Signature-256` header (`sha256=<signature>`) is the HMAC-SHA256 of
  the body.

Once a signing secret is set, a missing or wrong signature for that sender returns `401`.
The demo accepts unsigned events from other sources and when a secret is missing.
Before exposing a route, change `verify` in `receive.ts` to reject requests when the
sender's secret is unavailable.

The service is private by default. To expose only the Stripe webhook, set the Stripe
secret in the target environment and add an `expose` rule to `api` in
`encore.service.json`, naming the gateway that serves it (`api` here).

```json
{
  "api": {
    "specs": [{ "type": "http", "prefix": "/{{name}}", "name": "{{ident}}" }],
    "expose": [{ "gateway": "api", "path": "/{{name}}/webhooks/stripe" }]
  }
}
```

Add a separate rule for `/{{name}}/webhooks/github` if you also use GitHub.

## Routes

With `encore run` running, call the service through the service proxy at
`{{name}}.localhost:4000/{{name}}`:

```bash
# Receive a webhook: /{{name}}/webhooks/<source>.
curl -X POST http://{{name}}.localhost:4000/{{name}}/webhooks/stripe \
  -H "Content-Type: application/json" \
  -d '{"type": "payment_intent.succeeded", "data": {"object": {"amount": 2000}}}'

# A signed GitHub webhook.
SECRET="your-github-secret"
PAYLOAD='{"ref":"refs/heads/main"}'
SIG="sha256=$(printf '%s' "$PAYLOAD" | openssl dgst -sha256 -hmac "$SECRET" | sed 's/^.* //')"
curl -X POST http://{{name}}.localhost:4000/{{name}}/webhooks/github \
  -H "Content-Type: application/json" \
  -H "X-GitHub-Event: push" \
  -H "X-Hub-Signature-256: $SIG" \
  -d "$PAYLOAD"

# The 50 most recent events, and one of them.
curl http://{{name}}.localhost:4000/{{name}}/events
curl http://{{name}}.localhost:4000/{{name}}/events/1

# The 50 most recent notifications, and how many there are of each event type.
curl http://{{name}}.localhost:4000/{{name}}/notifications
curl http://{{name}}.localhost:4000/{{name}}/notifications/stats
```

To send real, signed Stripe events locally, use the [Stripe CLI](https://docs.stripe.com/stripe-cli):

```bash
stripe listen --forward-to {{name}}.localhost:4000/{{name}}/webhooks/stripe
stripe trigger payment_intent.succeeded
```

The event type is read from GitHub's `X-GitHub-Event` header, Stripe's `type` field, or an
`event` or `event_type` field from other senders. A body that is not a JSON object is stored as
`{"raw": "<body>"}`. Change `importantEvents` in `events.ts` to choose what becomes a
notification.

## Files

- `index.ts`: the HTTP server (`Bun.serve`) and its routes, and the `start()` call that starts the
  subscriptions.
- `receive.ts`: the receiving route and the signature checks.
- `events.ts`: the database, the topic, its two subscriptions, and the queries the read routes run.
- `migrations/`: the database schema, applied by Encore before the service starts.
