<p align="center" dir="auto">
<a href="https://encore.dev"><img src="https://user-images.githubusercontent.com/78424526/214602214-52e0483a-b5fc-4d4c-b03e-0b7b23e012df.svg" width="160px" alt="encore icon"></img></a><br/><br/>
<b>Encore Templates</b><br/>
App and service templates for the <a href="https://github.com/encoredev/encore">Encore</a> Cloud SDK in TypeScript, Go, Python and Rust.
</p>

These examples declare infrastructure in application code. Run Postgres and Pub/Sub
locally with the Encore CLI, then choose whether to [deploy to AWS or Google Cloud](#deploy-to-aws-or-google-cloud).

- For a **new app**, start with a [Next.js guestbook with Postgres](apps/nextjs-postgres)
  or a [Hello World app](#app-templates) in your language.
- For an **existing backend**, the Encore Cloud SDK works with [your API framework](#use-your-web-framework).
  You can [add one service at a time](https://encore.dev/docs/platform/migration/migrate-to-encore)
  without rewriting your routes or middleware. To try it in a separate app first,
  [run a background job locally](#test-a-background-job-locally).
- In an **existing Encore app**, add a [service template](#templates) with `encore service new`.
  These templates use the Cloud SDK (`encore.app.json`). For `encore.app`, see the
  [Encore v1 examples](https://github.com/encoredev/examples/tree/main).

## Install Encore

- **macOS:** `brew install encoredev/tap/encore`
- **Linux:** `curl -L https://encore.dev/install.sh | bash`
- **Windows:** `iwr https://encore.dev/install.ps1 | iex`

## Use your web framework

The [service templates](services) in this repo power `encore service new`.
Try a template in a separate app or use the linked guides and code to add
infrastructure to routes you already have.

| Framework | Runnable example | Using your own app |
| --- | --- | --- |
| Express | [Record shipment events with Pub/Sub and Postgres](services/typescript-express) | [Deploy an Express TypeScript API to AWS](https://encore.dev/docs/guides/express-typescript-aws) |
| NestJS | [Upload files to a private bucket and count words in the background](services/typescript-nestjs) | [Add file uploads and background jobs to NestJS](https://encore.dev/docs/guides/nestjs-file-uploads) |
| AdonisJS | [Sign up users and issue access tokens](services/typescript-adonisjs) | [Connect Lucid to Postgres and keep your migrations](services/typescript-adonisjs/config/database.ts) |
| Hono | [Keep short-lived drafts in Redis](services/typescript-hono) | [Serve a Hono app on Node.js](https://encore.dev/docs/frameworks) |
| ElysiaJS | [Claim tickets without overselling on Bun](services/typescript-elysia) | [Pass a Fetch handler to Encore](services/typescript-elysia/server.ts) |
| FastAPI | [Store notes in Postgres](services/python-fastapi) or [queue a receipt and save it in Postgres](apps/fastapi-postgres-queue) | [Add background jobs to FastAPI](https://encore.dev/docs/guides/fastapi-background-jobs) |
| Django | [Manage notes with the Django ORM and admin](services/python-django) | [Use Django's migrations with Postgres](https://encore.dev/docs/py/primitives/databases#using-django) |
| Flask | [Save notes from async views](services/python-flask) | [Serve a WSGI app with an ASGI adapter](https://encore.dev/docs/frameworks) |
| Starlette | [Queue a CSV export and download it when ready](services/python-starlette) | [Add a Pub/Sub subscriber in Python](https://encore.dev/docs/py/primitives/pubsub) |
| Axum (Rust) | [Store todos in Postgres](services/rust-axum) or [save receipts in a private bucket](services/rust-axum-object-storage) | [Add S3 or Cloud Storage to an Axum API](https://encore.dev/docs/guides/axum-object-storage) |

The [full catalog](#templates) also includes Fastify, Next.js, Directus and Prisma.

With the Encore CLI v2, Node.js 22.18+ and npm, try Express and NestJS locally
without a cloud account. Start outside any other Encore app.

```bash
mkdir framework-trial && cd framework-trial
encore app init
encore service new warehouse --template typescript-express
encore service new packing --template typescript-nestjs
encore test
encore run
```

Try the requests in `warehouse/README.md` and `packing/README.md`. Each service
has its own database and subscription. Neither exposes routes publicly.

## Test a background job locally

Suppose your API runs on ECS with RDS or on Cloud Run with Cloud SQL. You want to
accept webhooks without making the sender wait for a database write. Try that change
with synthetic events before connecting the API or giving a worker access to your database.

With [Bun](https://bun.sh/) installed, start a small TypeScript app and add the
[webhook processor](services/typescript-webhook-processor) alongside its HTTP service.
This trial runs locally without a cloud account.

```bash
encore app new worker-trial --template hello-world-typescript
cd worker-trial
encore service new hooks --template typescript-webhook-processor
encore test --services hooks
```

The [tests](services/typescript-webhook-processor/events.test.ts) exercise two
subscriptions to the same topic. One can store a notification while the other retries
a failed insert. Delivering the same message again leaves one row in each table.
Each test gets its own local Postgres database and controls when messages are delivered.

Start the app with `encore run` to see automatic delivery. In another terminal, send a
sample event. Use the port Encore prints if it differs from 4000.

```bash
curl http://hooks.localhost:4000/hooks/webhooks/demo -H 'Content-Type: application/json' \
  -d '{"event":"release","version":"1.0"}'
```

Once the subscribers have run, look for the release in both responses.

```bash
curl http://hooks.localhost:4000/hooks/events
curl http://hooks.localhost:4000/hooks/notifications
```

If either list is empty, repeat the reads. Keep the unsigned demo route private.
Use `encore run stop` in the app directory to stop the session.

## Deploy to AWS or Google Cloud

When you connect your AWS account or Google Cloud project, the Encore Platform
can set up the compute, networking and permissions needed to run your service.
For the webhook example, it also provisions the database, topic and subscriptions
declared in [`events.ts`](services/typescript-webhook-processor/events.ts).
You can start with an empty cloud account and no Terraform configuration.

| Component | [AWS](https://encore.dev/docs/platform/infrastructure/aws) | [Google Cloud](https://encore.dev/docs/platform/infrastructure/gcp) |
| --- | --- | --- |
| Service | ECS on Fargate or EKS | Cloud Run or GKE |
| Postgres database | Amazon RDS | Cloud SQL |
| Topic and subscriptions | SNS and SQS | Pub/Sub |

This requires a [paid plan](https://encore.dev/pricing) plus your cloud bill.
Follow the deployment guide for [your AWS account](https://encore.dev/docs/platform/deploy/aws)
or [your Google Cloud project](https://encore.dev/docs/platform/deploy/gcp) and check the
[target environment, region and branch](https://encore.dev/docs/platform/deploy/deploying).

If you already manage your API and database with Terraform, you can
[deploy the webhook processor alongside them](https://encore.dev/docs/platform/migration/from-iac).
Terraform keeps managing those resources. Encore creates a separate database
and topic for the processor. You don't need to import your existing resources
or move them out of Terraform state.

If your team manages all infrastructure, you can [use your own CI/CD pipeline](https://encore.dev/docs/self-host/ci-cd)
and supply the resource configuration yourself.

## Add a service from a template

Run this in your app:

```bash
encore service new billing
```

In a terminal, this opens a picker with a tab per category, a language filter, a search over
the templates' descriptions, and a preview of the files each one adds. Use the template's
directory name to skip the picker, or describe the service to search for matches.

```bash
encore service new billing --template typescript-stripe
encore service new billing --describe "accept card payments"
```

`encore service new` fills in the service's name, adds the dependencies and installs them.
Then it prints the secrets the service needs. Each template's `README.md` lists its routes and
any other setup step.

## Templates

The categories are the picker's tabs:

- **integration:** a third-party service, such as Stripe, Resend, Slack, Clerk or Sentry.
- **framework:** a web framework or library, such as Fastify, Next.js, FastAPI or Axum.
- **demo:** shows what Encore itself does, such as Postgres, Pub/Sub, cron or object storage.

### TypeScript

| Template | Category | Description |
| -- | -- | -- |
| [`typescript-adonisjs`](services/typescript-adonisjs) | framework | AdonisJS API with Postgres and token authentication |
| [`typescript-clerk`](services/typescript-clerk) | integration | Clerk Authentication |
| [`typescript-directus`](services/typescript-directus) | framework | Directus blog with Postgres, Redis and object storage |
| [`typescript-elysia`](services/typescript-elysia) | framework | ElysiaJS ticket API with Postgres |
| [`typescript-express`](services/typescript-express) | framework | Express API with Postgres and Pub/Sub |
| [`typescript-fastify`](services/typescript-fastify) | framework | Fastify REST API with Postgres |
| [`typescript-file-upload`](services/typescript-file-upload) | demo | File Uploads |
| [`typescript-hello-world`](services/typescript-hello-world) | demo | Hello World |
| [`typescript-hono`](services/typescript-hono) | framework | Hono API with expiring Redis drafts |
| [`typescript-nestjs`](services/typescript-nestjs) | framework | NestJS file uploads with a background job |
| [`typescript-nextjs`](services/typescript-nextjs) | framework | Next.js app with Postgres |
| [`typescript-primitive`](services/typescript-primitive) | integration | Estimate a background job against a project budget with Primitive |
| [`typescript-prisma`](services/typescript-prisma) | framework | Prisma REST API |
| [`typescript-resend`](services/typescript-resend) | integration | Transactional Email with Resend |
| [`typescript-sentry`](services/typescript-sentry) | integration | Sentry Error Tracking |
| [`typescript-signup-events`](services/typescript-signup-events) | demo | User Signups with Welcome Emails |
| [`typescript-slack-bot`](services/typescript-slack-bot) | integration | Slack Bot (cowsay) |
| [`typescript-stripe`](services/typescript-stripe) | integration | Stripe Checkout Payments |
| [`typescript-todo-api`](services/typescript-todo-api) | demo | Todo REST API |
| [`typescript-uptime-monitor`](services/typescript-uptime-monitor) | demo | Uptime Monitor |
| [`typescript-url-shortener`](services/typescript-url-shortener) | demo | URL Shortener |
| [`typescript-webhook-processor`](services/typescript-webhook-processor) | demo | Webhook processing with Postgres, Pub/Sub and retry tests |

### Go

| Template | Category | Description |
| -- | -- | -- |
| [`go-hello-world`](services/go-hello-world) | demo | Hello World |
| [`go-slack-bot`](services/go-slack-bot) | integration | Slack Bot (cowsay) |
| [`go-todo-api`](services/go-todo-api) | demo | Todo REST API |
| [`go-uptime-monitor`](services/go-uptime-monitor) | demo | Uptime Monitor |
| [`go-url-shortener`](services/go-url-shortener) | demo | URL Shortener |
| [`go-webhook-processor`](services/go-webhook-processor) | demo | Webhook processing with Postgres and Pub/Sub |

### Python

| Template | Category | Description |
| -- | -- | -- |
| [`python-django`](services/python-django) | framework | Django Notes API |
| [`python-fastapi`](services/python-fastapi) | framework | FastAPI notes API with Postgres |
| [`python-flask`](services/python-flask) | framework | Flask Notes API |
| [`python-hello-world`](services/python-hello-world) | demo | Hello World |
| [`python-starlette`](services/python-starlette) | framework | Starlette CSV exports with Pub/Sub |

### Rust

| Template | Category | Description |
| -- | -- | -- |
| [`rust-axum`](services/rust-axum) | framework | Axum REST API with Postgres |
| [`rust-axum-object-storage`](services/rust-axum-object-storage) | demo | Axum API with private object storage |
| [`rust-hello-world`](services/rust-hello-world) | demo | Hello World |

## App templates

[`apps/`](apps) holds whole apps that `encore app new` offers as a starting point, next to an
empty app:

| Template | Languages | Description |
| -- | -- | -- |
| [`fastapi-postgres-queue`](apps/fastapi-postgres-queue) | Python | FastAPI with Postgres and background jobs |
| [`hello-world-go`](apps/hello-world-go) | Go | Hello World |
| [`hello-world-python`](apps/hello-world-python) | Python | Hello World |
| [`hello-world-rust`](apps/hello-world-rust) | Rust | Hello World |
| [`hello-world-typescript`](apps/hello-world-typescript) | TypeScript | Hello World |
| [`nextjs-postgres`](apps/nextjs-postgres) | TypeScript | Next.js with Postgres |
| [`polar-checkout`](apps/polar-checkout) | TypeScript | Polar checkout and signed webhooks with Express |
| [`resend-go`](apps/resend-go) | Go | Send a test email with Resend and `net/http` |
| [`resend-typescript`](apps/resend-typescript) | TypeScript | Send email with Resend, Express and Pub/Sub |
| [`temporal-orders`](apps/temporal-orders) | TypeScript | Process orders and retry shipments with Temporal and Postgres |
| [`uptime-monitor`](apps/uptime-monitor) | TypeScript, Go, Python | Uptime Monitor |

[`apps/README.md`](apps/README.md) describes how to write one.

## Contribute a template

[`services/README.md`](services/README.md) describes how to write a template, and
[`services/schema.json`](services/schema.json) describes its `meta.json`. To try a template
before it is merged, point the CLI at your checkout:

```bash
ENCORE_SERVICE_TEMPLATES_DIR=path/to/examples/services encore service new billing -t typescript-stripe
```

For a new template, add a request and its expected response to
[`.github/smoke.py`](.github/smoke.py). Run it from the repository root with the
Encore CLI, Python 3, curl and the template's own tools installed:

```sh
python3 .github/smoke.py apps/hello-world-go services/typescript-express
```

The check creates a temporary app from your checkout, runs the template's tests
and type checks, starts Encore, then checks the HTTP response. Use test data and
keep the example runnable without third-party credentials. The Temporal example
also needs the Temporal CLI and ports 4000 and 7233 available.

CI validates the whole catalog on each pull request and runs the changed templates.
Changes to shared files, the weekly run and manual runs exercise every template.

## License

[MIT](LICENSE)
