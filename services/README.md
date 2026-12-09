# Service templates

Templates for `encore service new`, which adds one service to an existing Encore app.

Each directory here is one template, and its name is the template's id (lowercase letters,
digits and dashes). The directory holds the service exactly as it is written into the app,
plus a `meta.json` describing it:

```json
{
  "$schema": "../schema.json",
  "title": "Hello World",
  "description": "A minimal HTTP service with one route.",
  "lang": "go",
  "category": "demo",
  "tags": ["http"]
}
```

[`schema.json`](schema.json) describes every field. `description` matters most: it is what a
user's request (`encore service new` asks what the service should do) is matched against.
`category` is the section of the template picker it is listed in:

- `integration`: a third-party service, such as Stripe, Resend, Slack, Clerk or Sentry.
- `framework`: a web framework or library, such as FastAPI, Django, Axum, Fastify or Prisma.
  Set `framework` too.
- `demo`: shows what Encore itself does, such as Postgres, Pub/Sub, cron or object storage.

## Writing a template

- Put an `encore.service.json` at the top of the directory. Its `lang` must match `lang` in
  `meta.json`. Start it with `"$schema": "https://encore.dev/schemas/service.schema.json"`, so
  an editor validates and completes it.
- Three placeholders are filled in, in every file's contents and path: `{{name}}` is the
  service's name, which is kebab-case (`user-events`); `{{ident}}` is the same name as an
  identifier, in snake_case (`user_events`); `{{kebab}}` is it in kebab-case, as `{{name}}`
  is. Use `"name": "{{name}}"` in `encore.service.json`.
- Mount the API under `/{{name}}` rather than `/`, since the service is added next to
  others. The service receives the full path, prefix included.
- Declare the API in `"api": { "specs": [...] }` and don't give it an `"expose"`: the app
  decides what its gateways serve, and every expose rule names a gateway the template can't
  know. When a third party has to reach a route, such as a webhook, say in the README which
  rule to add, e.g. `"expose": [{ "gateway": "api", "path": "/{{name}}/webhooks/{source}" }]`.
- Write a Go template's API with the Encore API framework: `"type": "encore-api"` and one
  `api.Service` (`framework.encore.dev/v2/api`), served with `encore.Run(API.Bind(svc))`.
  Encore reads its endpoints from the code, so it declares no `specs`. Don't set `Expose` in
  the code either, for the same reason as above.
- Serve each service with its SDK's entrypoint, which listens where Encore assigns the
  service, records a span per request, starts its Pub/Sub subscriptions and drains on
  shutdown: `encore.Run` in Go, `encore.run(app)` in Python, `encore::run(router)` in Rust,
  and `run(app)` from `@encore.dev/sdk` in TypeScript. A TypeScript service on its own server
  calls `start()` instead (a Pub/Sub subscription handles no messages until it does): with
  `Bun.serve`, wrap its options in `instrument()` from `@encore.dev/sdk/tracing/bun` and take
  the address from `listenAddr()`; with Next.js, call `start()` in `instrumentation.ts`'s
  `register()`.
- Derive every resource name from the service name, so the same template can be added to
  an app twice: `{{ident}}` for databases, which are snake_case, and `{{kebab}}` for the
  kebab-case names of topics, subscriptions, buckets and cron jobs.
- Depend on the Encore SDK as published (`sdk.encore.dev/v2`, `@encore.dev/sdk`, `encore-dev`),
  with no lockfile, `go.sum` or local path overrides. Write `{{sdk_version}}` for its version,
  pinned exactly: `"@encore.dev/sdk": "{{sdk_version}}"` in `package.json`,
  `"encore-dev=={{sdk_version}}"` in `pyproject.toml`, `encore-dev = "={{sdk_version}}"` in
  `Cargo.toml`. The CLI fills in its own version, which every SDK package is released at, spelled
  for the file (`2.0.0a9` in Python manifests, `2.0.0-alpha.9` elsewhere); a CLI built from source
  points the dependency at its checkout instead. Go needs no version: `require sdk.encore.dev/v2
  v2.0.0` (and `framework.encore.dev/v2 v2.0.0`, the API framework) is replaced with the
  installed SDK.
- Don't tell the user to install packages. `encore service new` runs the install for the
  service's package manager: `bun install` (or npm, pnpm, yarn: `package.json`'s
  `packageManager` field decides, then the program `encore.service.json` runs it with),
  `uv sync`, or `cargo fetch`.
- Make it run without third-party accounts: read API keys from Encore secrets, and when one
  is unset (an empty string in TypeScript), skip the call with a log line or answer 503
  naming the secret. Never verify a signature with an empty key.
- Include a `README.md` for the user: the routes, with curl examples through the service
  proxy (`{{name}}.localhost:4000/{{name}}/...`), the secrets to set (`encore secret set --service
  <name> <Secret>`) and any other setup step.
- Give each secret a doc comment saying what it is and where to get a value: `encore service
  new` prints it, with the command that sets it, for every secret the new service declares.
  It reads the service's databases, topics, buckets and cron jobs from the code the same way.
- Keep the files as text (UTF-8); binary files are skipped. A template's files are
  limited to 1 MiB in total.
- `meta.json` itself is not copied into the app.

Encore's platform reads this directory from the `cloud-sdk` branch and caches it for 10 minutes,
so a merged change shows up in the CLI within that time. To try a template before that, point
the CLI at a checkout of this directory:

```sh
ENCORE_SERVICE_TEMPLATES_DIR=path/to/examples/services encore service new billing -t typescript-stripe
```
