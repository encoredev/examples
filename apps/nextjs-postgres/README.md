# {{name}}

A full-stack guestbook built from two Encore services:

| Service     | Does                                                                     |
| ----------- | ------------------------------------------------------------------------ |
| `web`       | A Next.js app. Renders the guestbook page and calls `guestbook`.          |
| `guestbook` | A TypeScript API that stores the entries in Postgres.                     |

`web` calls `guestbook` from server-side code with `@encore.dev/sdk/services`.
`web/instrumentation.ts` starts Encore's runtime as Next.js starts, so each page
request is recorded in Encore's traces, along with its calls to `guestbook`.
The `api` gateway (`gateway/encore.gateway.json`) routes `/guestbook/...` to
`guestbook` and every other path to `web`.

## Run it

```bash
encore run
```

Open the guestbook at `http://web.localhost:4000`. Once deployed, it is at the root of
the environment's address, which the `api` gateway serves.

## Try the API

```bash
curl -X POST http://api.localhost:4000/guestbook/entries -d '{"name": "Ada", "message": "Hello!"}'
curl http://api.localhost:4000/guestbook/entries
```

## Endpoints

| Method | Path                 | Service   |
| ------ | -------------------- | --------- |
| GET    | `/guestbook/entries` | guestbook |
| POST   | `/guestbook/entries` | guestbook |

## Database

The `guestbook` database is declared in `guestbook/index.ts`. Encore provisions it and
applies the migrations in `guestbook/migrations/` when you run the app. Add a schema change
as the next numbered file, such as `migrations/2_add_email.up.sql`.

## Building

`next build` loads every route to read its configuration, without Encore's runtime. So
`web/guestbook.ts`, which uses the runtime, isn't imported at the top of the page and the
Server Action, but where they need it, with `await import("@/guestbook")`. Do the same for
other modules that use `@encore.dev/sdk`.
