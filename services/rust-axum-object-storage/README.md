# {{name}}

Save a receipt for a paid order in a private bucket. Axum handles the HTTP
requests. The [Rust Cloud SDK](https://encore.dev/docs/rs) provides object
storage locally, so you can try this without cloud credentials.

## Add the service

If the CLI already generated this service, skip to [Try it locally](#try-it-locally).

[Install the Encore CLI v2](https://encore.dev/docs/installation) and stable Rust
with Cargo. If you don't have an Encore app yet, run `encore app init` in an empty
directory. From the app root, add the example as `shop`.

```bash
encore service new shop --template rust-axum-object-storage
```

The CLI fetches the dependencies. Open `shop/README.md` for the commands below
with your service name filled in.

## Try it locally

Test and start the service from the app root. The first Cargo build can take a few minutes.

```bash
encore test --services {{name}}
encore run
```

In another terminal, read the sample order, save a receipt and read it back.
Use the port Encore prints if it differs from 4000.

```bash
url=http://{{name}}.localhost:4000/{{name}}/orders/1001
curl -i "$url"
curl -i -X PUT "$url/receipt"
curl -i "$url/receipt"
```

The first PUT returns `201 Created`. Both GETs should return the same JSON.

```json
{"id":"1001","status":"paid","total_cents":2499}
```

## Keep the first receipt

Change `"paid"` to `"refunded"` in [src/main.rs](src/main.rs) and repeat the
three requests. The order changes, but the PUT returns `409 Conflict` and the
receipt still says `"paid"`. The [conditional upload](https://encore.dev/docs/rs/primitives/object-storage#uploading-objects)
checks that the key doesn't exist as part of the write. The tests use isolated
buckets, so you can rerun them without clearing your local receipts.

The service exposes no routes through a gateway. Before exposing any, authenticate
callers and check their access to the order. The bucket is private, but the API
can still read its contents.

See [Add a private bucket to an existing Axum API](https://encore.dev/docs/guides/axum-object-storage)
for how to adapt your router and use Amazon S3 or Google Cloud Storage.
