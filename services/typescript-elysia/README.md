# {{name}}

An ElysiaJS API on Bun that lets callers claim tickets for a show. Postgres
checks availability and subtracts the requested quantity in a single update,
so two callers can't both claim the last seat.

## Add the service

If the CLI already generated this service, skip to [Try it locally](#try-it-locally).

[Install the Encore CLI v2](https://encore.dev/docs/installation) and [Bun](https://bun.sh/) 1.4+.
If you don't have an Encore app yet, run `encore app init` in an empty directory.
From the app root, add the ElysiaJS example as `tickets`.

```bash
encore service new tickets --template typescript-elysia
```

Open `tickets/README.md` for the commands below with your service name filled in.

## Try it locally

Test and start the service from the app root.

```bash
encore test --services {{name}}
encore run
```

In another terminal, check availability and claim three of the five tickets
for the sample show. Use the port Encore prints if it differs from 4000.

```bash
url=http://{{name}}.localhost:4000/{{name}}/shows/matinee
curl -i "$url"
curl -i "$url/claim" -H 'Content-Type: application/json' -d '{"quantity":3}'
curl -i "$url"
```

On a fresh database the last GET returns `{"remaining":2}`. Repeat the POST
and you'll get `409 Conflict`. Restarting the app keeps the local ticket count.

## How it works

The [migration](migrations/1_create_shows.up.sql) creates the show.
[app.ts](app.ts) uses Elysia's request schema to accept integers from 1 to 5.
The SQL update only changes a row with enough tickets left.
[The tests](tickets.test.ts) run competing requests against a fresh database
and check that invalid quantities don't change the count.

[server.ts](server.ts) hands Elysia's Fetch handler to Encore. The service has
no public gateway routes. Each successful request claims more tickets. Before
using it for sales, authenticate buyers and record each claim with an
idempotency key so a network retry can't reserve tickets twice.
