# Resend test email with Go

Send a test email with Go’s `net/http` router and the [Resend Go SDK](https://github.com/resend/resend-go). The Encore Cloud SDK runs your service locally and manages the API key.

## Run locally

Install the [Encore CLI v2](https://encore.dev/docs/installation) and Go 1.27.5 or newer. Create the app from a directory outside any existing Encore app. If you already generated this project, run only `encore run` from the app root.

```bash
encore app new mail-demo --template resend-go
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

Repeat the POST in the other terminal. A `200` response includes an email ID you can look up in the [Resend dashboard](https://resend.com/emails). Each send uses your quota. The fixed recipient [delivered@resend.dev](https://resend.com/docs/dashboard/emails/send-test-emails) simulates delivery. If you get `502`, check the key and its permissions. For a key restricted to a verified domain, change the sender in [main.go](email/main.go) to an address on that domain.

## Run the tests

From the app root, run the following command. Tests use an in-memory HTTP transport and never contact Resend.

```bash
cd email && go test ./...
```

## Add email to an existing Go API

The Encore Cloud SDK works with [your existing API framework](https://encore.dev/docs/frameworks).
This example uses `net/http`, but you can use any router that implements `http.Handler`.
Register the [send handler](email/main.go) on your router and pass it to
`encore.Run(router)` in place of `http.ListenAndServe(...)`. Your existing routes
and middleware stay in place.

Keep the send route private. If you expose it, add authentication, authorization
and rate limits first.

## Deploy to AWS or Google Cloud

The Encore Platform provisions the compute, networking and permissions to run
the Go service in your AWS account or Google Cloud project. Resend handles email
delivery. You don't need a queue or database for this example.

If you manage an API and database with Terraform, you can
[deploy the Go email service alongside them](https://encore.dev/docs/platform/migration/from-iac).
You can keep managing both with Terraform without importing either into Encore.

1. From the app root, run `encore auth login`, then `encore platform link` if the app is unlinked.
2. Connect your [AWS account](https://encore.dev/docs/platform/deploy/aws) or [Google Cloud project](https://encore.dev/docs/platform/deploy/gcp). Create an environment named `email-test` and choose a deployment branch. A paid Encore plan and cloud provider charges apply.
3. Run `encore secret set --env email-test email.ResendAPIKey` and enter a separate key.
4. Commit the app, push to the configured branch on the linked remote and check `GET /health` at the deployed gateway URL. The send route stays private.
