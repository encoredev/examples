# Resend test email with Express and Pub/Sub

Send a test email with Express and the [Resend Node.js SDK](https://github.com/resend/resend-node). The Encore Cloud SDK runs your service locally and manages the API key. Try a direct send or use Pub/Sub to deliver the message in the background.

## Run locally

Install the [Encore CLI v2](https://encore.dev/docs/installation) and Node.js 22.18 or newer with npm. Create the app from a directory outside any existing Encore app. If you already generated this project, run only `encore run` from the app root.

```bash
encore app new mail-demo --template resend-typescript
cd mail-demo
encore run
```

In another terminal, try the public health check and the private send route. You can run both without an API key.

```bash
curl -i http://localhost:4000/api/health
curl -i -X POST http://localhost:4000/email/send
```

Expect `204` for health and `503` for a missing key. Only `GET /health` is exposed through the `api` gateway. The [local proxy](https://encore.dev/docs/local-development) strips `/email` and passes `POST /send` directly to the private service. Use the port printed by Encore if it differs from 4000.

## Test delivery

Create a [Resend API key](https://resend.com/api-keys) with sending access. Stop the app, then run these commands from the app root. Paste the key at the prompt. Keep the local `secrets.user.toml` file out of Git.

```bash
encore secret set email.ResendAPIKey
encore run
```

Repeat the POST in the other terminal. A `200` response includes an email ID you can look up in the [Resend dashboard](https://resend.com/emails). Each send uses your quota. The fixed recipient [delivered@resend.dev](https://resend.com/docs/dashboard/emails/send-test-emails) simulates delivery. If you get `502`, check the key and its permissions. For a key restricted to a verified domain, change the sender in [send.ts](email/send.ts) to an address on that domain.

## Queue a message

```bash
curl -i -X POST http://localhost:4000/email/queue
```

The private route returns `202` and a request ID when Pub/Sub accepts the job. Look for that request ID and the Resend email ID in the service logs. A failed delivery throws so Pub/Sub can retry. Each attempt for the same job uses the same [idempotency key](https://resend.com/docs/dashboard/emails/idempotency-keys). Resend retains it for 24 hours. Calling `/queue` again creates a new job. For longer retry windows, record completed jobs in durable storage.

## Run the tests

From the app root, run the following command. Tests use a fake mailer and never contact Resend.

```bash
cd email && npm run typecheck && npm test
```

## Deploy to your own cloud

Keep your [existing framework](https://encore.dev/docs/frameworks) and infrastructure if you add this example to an app. Expose a send route publicly only after adding authentication, authorization and rate limits.

1. From the app root, run `encore auth login`, then `encore platform link` if the app is unlinked.
2. Connect your [AWS account](https://encore.dev/docs/platform/deploy/aws) or [Google Cloud project](https://encore.dev/docs/platform/deploy/gcp). Create an environment named `email-test` and choose a deployment branch. A paid Encore plan and cloud provider charges apply.
3. Run `encore secret set --env email-test email.ResendAPIKey` and enter a separate key.
4. Commit the app, push to the configured branch on the linked remote and check `GET /health` at the deployed gateway URL. Both send routes stay private.
