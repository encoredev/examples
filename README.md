<p align="center" dir="auto">
<a href="https://encore.dev"><img src="https://user-images.githubusercontent.com/78424526/214602214-52e0483a-b5fc-4d4c-b03e-0b7b23e012df.svg" width="160px" alt="encore icon"></img></a><br/><br/>
<b>Encore Templates</b><br/>
Service templates for the <a href="https://github.com/encoredev/encore">Encore</a> Cloud SDK, in TypeScript, Go, Python and Rust.
</p>

Each template is one service that `encore service new` adds to an existing Encore app. They
live in [`services/`](services), one directory per template, and the directory's name is the
template's id.

## Install Encore

- **macOS:** `brew install encoredev/tap/encore`
- **Linux:** `curl -L https://encore.dev/install.sh | bash`
- **Windows:** `iwr https://encore.dev/install.ps1 | iex`

## Add a service from a template

Run this in your app:

```bash
encore service new billing
```

In a terminal, this opens a picker with a tab per category, a language filter, a search over
the templates' descriptions, and a preview of the files each one adds. To skip the picker,
name a template, or describe the service and take the best match:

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
| [`typescript-clerk`](services/typescript-clerk) | integration | Clerk Authentication |
| [`typescript-fastify`](services/typescript-fastify) | framework | Fastify REST API with Postgres |
| [`typescript-file-upload`](services/typescript-file-upload) | demo | File Uploads |
| [`typescript-hello-world`](services/typescript-hello-world) | demo | Hello World |
| [`typescript-nextjs`](services/typescript-nextjs) | framework | Next.js app with Postgres |
| [`typescript-prisma`](services/typescript-prisma) | framework | Prisma REST API |
| [`typescript-resend`](services/typescript-resend) | integration | Transactional Email with Resend |
| [`typescript-sentry`](services/typescript-sentry) | integration | Sentry Error Tracking |
| [`typescript-signup-events`](services/typescript-signup-events) | demo | User Signups with Welcome Emails |
| [`typescript-slack-bot`](services/typescript-slack-bot) | integration | Slack Bot (cowsay) |
| [`typescript-stripe`](services/typescript-stripe) | integration | Stripe Checkout Payments |
| [`typescript-todo-api`](services/typescript-todo-api) | demo | Todo REST API |
| [`typescript-uptime-monitor`](services/typescript-uptime-monitor) | demo | Uptime Monitor |
| [`typescript-url-shortener`](services/typescript-url-shortener) | demo | URL Shortener |
| [`typescript-webhook-processor`](services/typescript-webhook-processor) | demo | Webhook Processor |

### Go

| Template | Category | Description |
| -- | -- | -- |
| [`go-hello-world`](services/go-hello-world) | demo | Hello World |
| [`go-slack-bot`](services/go-slack-bot) | integration | Slack Bot (cowsay) |
| [`go-todo-api`](services/go-todo-api) | demo | Todo REST API |
| [`go-uptime-monitor`](services/go-uptime-monitor) | demo | Uptime Monitor |
| [`go-url-shortener`](services/go-url-shortener) | demo | URL Shortener |
| [`go-webhook-processor`](services/go-webhook-processor) | demo | Webhook Processor |

### Python

| Template | Category | Description |
| -- | -- | -- |
| [`python-django`](services/python-django) | framework | Django Notes API |
| [`python-fastapi`](services/python-fastapi) | framework | FastAPI Notes API |
| [`python-flask`](services/python-flask) | framework | Flask Notes API |
| [`python-hello-world`](services/python-hello-world) | demo | Hello World |

### Rust

| Template | Category | Description |
| -- | -- | -- |
| [`rust-axum`](services/rust-axum) | framework | Axum REST API with Postgres |
| [`rust-hello-world`](services/rust-hello-world) | demo | Hello World |

## App templates

[`apps/`](apps) holds whole apps that `encore app new` offers as a starting point, next to an
empty app:

| Template | Languages | Description |
| -- | -- | -- |
| [`go-hello-world`](apps/go-hello-world) | Go | Hello World in Go |
| [`nextjs-postgres`](apps/nextjs-postgres) | TypeScript | Next.js with Postgres |
| [`python-hello-world`](apps/python-hello-world) | Python | Hello World in Python |
| [`rust-hello-world`](apps/rust-hello-world) | Rust | Hello World in Rust |
| [`typescript-hello-world`](apps/typescript-hello-world) | TypeScript | Hello World in TypeScript |
| [`uptime-monitor`](apps/uptime-monitor) | TypeScript, Go, Python | Uptime Monitor |

[`apps/README.md`](apps/README.md) describes how to write one.

## Contribute a template

[`services/README.md`](services/README.md) describes how to write a template, and
[`services/schema.json`](services/schema.json) describes its `meta.json`. To try a template
before it is merged, point the CLI at your checkout:

```bash
ENCORE_SERVICE_TEMPLATES_DIR=path/to/examples/services encore service new billing -t typescript-stripe
```

## License

[MIT](LICENSE)
