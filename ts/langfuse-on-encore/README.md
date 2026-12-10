# Langfuse on Encore

[Langfuse](https://github.com/langfuse/langfuse), the open-source LLM observability platform, running on Encore's Cloud SDK. Its Postgres, ClickHouse, Redis and four object storage buckets are declared in its own code, so `encore run` starts the whole stack locally with no Docker Compose, and the same declarations can provision the infrastructure in your own AWS or GCP account.

Read about how it was done in [Replacing Langfuse's Docker Compose, Helm, and Terraform with 64 lines of TypeScript](https://encore.dev/blog/langfuse-on-encore).

## What's in this directory

Langfuse's Enterprise Edition directories can't be redistributed, so this example doesn't copy Langfuse. Instead it holds:

- `langfuse-encore.patch`: the changes that put Langfuse on Encore, made against Langfuse commit [`ce10496`](https://github.com/langfuse/langfuse/commit/ce1049696d188e1e6cfcca104c26f95be7751df6). They touch only Langfuse's MIT-licensed code.
- `setup.sh`: clones Langfuse at that commit, applies the patch and builds what a fresh checkout needs.

## Prerequisites

- **Encore CLI 2.0.6 or later**
  - macOS: `brew install encoredev/tap/encore` (or `brew upgrade encoredev/tap/encore` if you have Encore v1)
  - Linux: `curl -L https://encore.dev/install.sh | bash`
- **Node.js** 20.19+ or 22.12+, and **pnpm**
- **Rust** (`cargo`), for Langfuse's native addon and its AI gateway

No Docker is needed: Encore runs Postgres, ClickHouse, Redis and object storage itself.

## Run it

```bash
./setup.sh                     # clones into ./langfuse; takes a few minutes
cd langfuse
cp env.encore.example .env     # Langfuse's own settings, with dummy local values
./scripts/encore-migrate.sh    # Prisma migrations for Postgres, Langfuse's for ClickHouse
encore run
```

Langfuse is then served at http://localhost:4000/web. The example `.env` seeds a demo organisation and project, so you can sign in as `demo@encore.dev` / `encore-demo-password`, and use the API keys `pk-lf-encore-port` / `sk-lf-encore-port`.

If port 4000 is taken, `encore run` picks the next free one; `encore status` shows which.

## Send a trace

```bash
T=$(uuidgen | tr A-Z a-z); NOW=$(date -u +%Y-%m-%dT%H:%M:%S.000Z)
curl -u pk-lf-encore-port:sk-lf-encore-port -H 'content-type: application/json' \
  http://localhost:4000/web/api/public/ingestion -d '{"batch":[
    {"id":"'$(uuidgen)'","type":"trace-create","timestamp":"'$NOW'","body":{"id":"'$T'","name":"hello","timestamp":"'$NOW'"}},
    {"id":"'$(uuidgen)'","type":"generation-create","timestamp":"'$NOW'","body":{"id":"'$(uuidgen)'","traceId":"'$T'","name":"llm","startTime":"'$NOW'"}}
  ]}'

# a few seconds later
curl -u pk-lf-encore-port:sk-lf-encore-port http://localhost:4000/web/api/public/traces/$T
```

That one request touches all four kinds of infrastructure: the API key is checked in Postgres, the raw event goes to object storage, a job goes onto Redis, and the worker writes the trace to ClickHouse. It also shows up in the UI.

## Where to look

- `packages/shared/src/server/encore/resources.ts`: the seven resource declarations.
- `web/encore-infra.mjs`, `web/src/encore-infra.ts`, `worker/src/encore-infra.ts`: each service binds the resources it uses, which is where Encore derives its permissions.
- `ai-gateway/src/config.rs`: the Rust gateway's one reference, to Redis.
- `packages/shared/src/server/encore/storage.ts`: Langfuse's storage interface implemented on Encore's bucket API.
- `scripts/encore-migrate.sh`: how the existing Prisma and ClickHouse migrations run against Encore's databases.

## Known limitations

- Encore's bucket API doesn't yet support resuming a paginated listing, choosing a multipart part size, or constraining signed URLs beyond an expiry time. Langfuse works without them.
- The AI gateway starts unconfigured, as it does in Langfuse's own Docker Compose setup. See Langfuse's [AI gateway docs](https://langfuse.com/self-hosting/configuration/ai-gateway) to enable it.
- This has been run locally. Deploying with Encore provisions Postgres, Redis and the buckets in your cloud account, and ClickHouse on ClickHouse Cloud.

## License

Langfuse is © ClickHouse, Inc. The patch modifies only Langfuse's MIT-licensed code and is offered under the same MIT license. See Langfuse's [LICENSE](https://github.com/langfuse/langfuse/blob/main/LICENSE).
