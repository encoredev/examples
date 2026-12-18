# {{name}}

An Express 5 API that accepts shipment notifications from a warehouse. The POST
route publishes a shipment ID to a Pub/Sub topic. A subscriber in the same service
saves the ID and the time it was first recorded in Postgres.

## Add the service

If the CLI already generated this service, skip to [Try it locally](#try-it-locally).

[Install the Encore CLI v2](https://encore.dev/docs/installation) and use Node.js
22.18+ with npm. If you don't have an Encore app yet, run `encore app init` in
an empty directory.

From the app root, add the Express example as `warehouse`.

```bash
encore service new warehouse --template typescript-express
```

The CLI installs the npm dependencies. Open `warehouse/README.md` for the commands
below with your service name filled in.

## Try it locally

Test and start the service from the app root.

```bash
encore test --services {{name}}
encore run
```

In another terminal, send a notification and look up the shipment. Use the port
Encore prints if it differs from 4000.

```bash
url=http://{{name}}.localhost:4000/{{name}}/shipments/order-1001
curl -i -X POST "$url"
curl -i "$url"
```

`202 Accepted` means the message was published. If the read returns `404`, repeat
the GET once the subscriber has run. You'll see the shipment's `id` and `recorded_at`.
Send the same ID again and the timestamp stays the same. IDs can contain up to
64 letters, digits, hyphens or underscores.

## How it works

- [server.ts](server.ts) passes the Express app to `run(app)`. Encore listens on
  the assigned port and starts the subscription. Express still handles routing
  and validation.
- [app.ts](app.ts) declares the topic, subscription and database. The
  [primary key](migrations/1_create_shipments.up.sql) and `ON CONFLICT` make
  repeated deliveries safe.
- [shipments.test.ts](shipments.test.ts) sends real HTTP requests and controls
  when messages reach the subscriber, so it can check both sides of the write.

This template doesn't expose any routes through a gateway. Before accepting
notifications from outside your app, authenticate the sender and authorize
reads. See [Add Postgres and Pub/Sub to an existing Express app and deploy to AWS](https://encore.dev/docs/guides/express-typescript-aws)
for a version with a shared secret and an API gateway.
