# App templates

Templates for `encore app new`, which offers them as a starting point next to an empty app.

Each directory here is one template, and its name is the template's id (lowercase letters,
digits and dashes). The directory holds the app exactly as it is written into the new app's
folder, minus `encore.app.json`, which `app new` writes. A `meta.json` describes it:

```json
{
  "$schema": "../schema.json",
  "title": "Uptime Monitor",
  "description": "Monitors whether websites are up.",
  "langs": ["typescript", "go", "python"],
  "tags": ["postgres", "pubsub"]
}
```

[`schema.json`](schema.json) describes every field. `langs` lists the languages of the app's
services, the main one first.

## Writing a template

- Include a `gateway/encore.gateway.json` declaring the `api` gateway. Only a gateway named
  `api` is served at the environment's own address once deployed:

  ```json
  {
    "$schema": "https://encore.dev/schemas/gateway.schema.json",
    "name": "api"
  }
  ```

- Start every `encore.service.json` with
  `"$schema": "https://encore.dev/schemas/service.schema.json"`, so an editor validates and
  completes it.
- Give every service fixed names and describe its API in a spec: OpenAPI for HTTP
  endpoints, a GraphQL schema, or gRPC protos. Expose on the gateway what an outside client
  needs, such as everything under the service's prefix. Services call each other's
  endpoints, and cron jobs reach theirs, without it:

  ```json
  "api": {
    "specs": [{ "type": "openapi", "spec": "openapi.yaml" }],
    "expose": [{ "gateway": "api", "path": "/site/{*rest}" }]
  }
  ```

  The spec is what the dashboards list and call, so give request fields an `example`.

  A Go service uses the Encore API framework instead: `"type": "encore-api"` and one
  `api.Service` (`framework.encore.dev/v2/api`). Encore reads its endpoints from the code, so
  it needs no spec, and `Expose: []string{"api"}` on the `api.Service` exposes them.

- Serve each service with its SDK's entrypoint, which listens where Encore assigns the
  service, records a span per request, starts its Pub/Sub subscriptions and drains on
  shutdown: `encore.Run` in Go, `encore.run(app)` in Python, `encore::run(router)` in Rust,
  and `run(app)` from `@encore.dev/sdk` in TypeScript. A TypeScript service on its own server
  calls `start()` instead (a Pub/Sub subscription handles no messages until it does): with
  `Bun.serve`, wrap its options in `instrument()` from `@encore.dev/sdk/tracing/bun` and take
  the address from `listenAddr()`; with Next.js, call `start()` in `instrumentation.ts`'s
  `register()`.
- Each `encore.service.json`'s `lang` must be listed in `langs`.
- The placeholders are filled in as in service templates, but `{{name}}`, `{{ident}}` and
  `{{kebab}}` are the app's name. `{{sdk_version}}` is the CLI's SDK version: use it for the
  Encore SDK in `package.json`, `pyproject.toml` and `Cargo.toml`. A `go.mod` requires
  `sdk.encore.dev/v2 v2.0.0`, and `framework.encore.dev/v2 v2.0.0` for the API framework, as
  the service templates do: `app new` moves both to the CLI's SDK and tidies it.
- Don't commit lock files, `go.sum` or `node_modules`: `app new` installs each service's
  dependencies.
- Add a `README.md` with the first requests to make through the gateway.

## Trying a template

Point `app new` at this directory instead of the Encore Platform:

```bash
ENCORE_APP_TEMPLATES_DIR=$PWD/apps encore app new my-app --template uptime-monitor
```
