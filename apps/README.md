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

- Include `gateway/encore.gateway.json` with `{ "name": "api" }`. Only a gateway named
  `api` is served at the environment's own address once deployed.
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

- Each `encore.service.json`'s `lang` must be listed in `langs`.
- The placeholders are filled in as in service templates, but `{{name}}`, `{{ident}}` and
  `{{kebab}}` are the app's name. `{{sdk_version}}` is the CLI's SDK version: use it for the
  Encore SDK in `package.json`, `pyproject.toml` and `Cargo.toml`. A `go.mod` requires
  `sdk.encore.dev/v2 v2.0.0`, as the service templates do: `app new` moves it to the CLI's
  SDK and tidies it.
- Don't commit lock files, `go.sum` or `node_modules`: `app new` installs each service's
  dependencies.
- Add a `README.md` with the first requests to make through the gateway.

## Trying a template

Point `app new` at this directory instead of the Encore Platform:

```bash
ENCORE_APP_TEMPLATES_DIR=$PWD/apps encore app new my-app --template uptime-monitor
```
