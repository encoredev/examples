# {{name}}

A Hono API that saves a short text draft in Redis and returns a random ID.
Anyone with the ID can read the draft until the key expires or is evicted.

## Add the service

If the CLI already generated this service, skip to [Try it locally](#try-it-locally).

[Install the Encore CLI v2](https://encore.dev/docs/installation) and Node.js 22.18+ with npm.
If you don't have an Encore app yet, run `encore app init` in an empty directory.
From the app root, add the Hono example as `scratchpad`.

```bash
encore service new scratchpad --template typescript-hono
```

Open `scratchpad/README.md` for the commands below with your service name filled in.

## Try it locally

Test and start the service from the app root.

```bash
encore test --services {{name}}
encore run
```

In another terminal, save a draft. Use the port Encore prints if it differs from 4000.

```bash
url=http://{{name}}.localhost:4000/{{name}}/drafts
curl -i "$url" -H 'Content-Type: text/plain' --data 'Ship on Friday'
```

The API returns `201 Created` with an `id`. Replace `ID` with that value to read the text.

```bash
curl -i "$url/ID"
# Ship on Friday
```

## How it works

[app.ts](app.ts) uses Hono to limit the body to 4 KiB and reject blank text.
One [Redis](https://encore.dev/docs/ts/primitives/redis) command sets both the
value and its ten-minute expiry. Missing and expired drafts return `404`.
[The tests](drafts.test.ts) expire a key immediately to exercise that path.

[server.ts](server.ts) passes the Hono app to `run(app)`. Encore serves its
Fetch handler on Node.js and runs Redis locally. The cache can lose data, so
keep a durable copy elsewhere for drafts you need to recover. The service has
no public gateway routes. Check ownership before serving private drafts.
