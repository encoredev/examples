# {{name}}

A [Next.js](https://nextjs.org) guestbook hosted by an Encore service. Its pages render on the
server and read straight from the service's own Postgres database: a Server Component lists
the entries, a Server Action signs the guestbook, and a route handler serves the entries as
JSON.

## How it is reached

The service hosts a frontend (the `frontend` section in `encore.service.json`), so Encore runs
`next dev` itself. The app is served at the root of its own origin, `http://{{name}}.localhost:4000`,
not under `/{{name}}` on the gateway; it is also on a `localhost` port of its own that stays the
same between runs. `encore run` prints both:

```
frontend {{name}} at http://{{name}}.localhost:4000 (or http://localhost:63861)
```

| Route | What it does |
| --- | --- |
| `GET /` | The guestbook page, with a form to sign it. |
| `GET /api/entries` | The newest 50 entries as JSON, newest first: `{"entries": [{"id": 1, "name": "...", "message": "...", "createdAt": "..."}]}`. |
| `POST /api/entries` | Adds `{"name": "...", "message": "..."}` and answers `201` with the entry, or `400`. |

```bash
curl -s {{name}}.localhost:4000/api/entries -d '{"name": "Ada", "message": "Hello!"}'
curl -s {{name}}.localhost:4000/api/entries
```

## Database

The database is named `{{ident}}` and declared in `db.ts`. Encore provisions it and applies the
migrations in `migrations/` when you run the app; no setup is needed beyond having Docker
running. Add a schema change as the next numbered file, such as
`migrations/2_add_email.up.sql`.

Being a service, this app can use anything else from `@encore.dev/sdk` on the server too:
secrets, Pub/Sub, object storage. Keep those imports out of `"use client"` modules.

`instrumentation.ts` starts Encore's runtime as Next.js starts, so each request is recorded in
Encore's traces. A Pub/Sub subscription receives messages once the module declaring it is
loaded and `start()` has run: to have it receive them from the start, import that module in
`register()` there.

## Building

`next build` loads every route to read its configuration, and nothing Encore runs is there to
give it a database. So `db.ts` isn't imported at the top of the pages and routes that use it,
but where they need it, with `await import("@/db")`. Do the same for other modules that declare
Encore resources.

## Calling other services

Server-side code calls the app's other services with `@encore.dev/sdk/clients`, which passes the
request's trace along. Declare the client in a module of its own, like `db.ts`, and import that
module where it is needed:

```ts
// billing.ts
import { serviceClient } from "@encore.dev/sdk/clients";

const billing = serviceClient("billing");

export async function listInvoices() {
  const res = await billing.fetch("/billing/invoices");
  if (!res.ok) throw new Error(`billing: ${res.status}`);
  return res.json();
}
```

```ts
const { listInvoices } = await import("@/billing");
```
