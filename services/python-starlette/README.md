# {{name}}

A Starlette API that exports sample orders to CSV in the background. A POST
queues the export on a Pub/Sub topic. A subscriber in the same service writes
the CSV to a private bucket, and a GET serves the completed file.

## Add the service

If the CLI already generated this service, skip to [Try it locally](#try-it-locally).

[Install the Encore CLI v2](https://encore.dev/docs/installation) and [uv](https://docs.astral.sh/uv/).
If you don't have an Encore app yet, run `encore app init` in an empty directory.
From the app root, add the Starlette example as `reports`.

```bash
encore service new reports --template python-starlette
```

Open `reports/README.md` for the commands below with your service name filled in.

## Try it locally

Test and start the service from the app root.

```bash
encore test --services {{name}}
encore run
```

In another terminal, request an export. Use the port Encore prints if it differs from 4000.

```bash
url=http://{{name}}.localhost:4000/{{name}}/exports
curl -i -X POST "$url"
```

The API returns `202 Accepted` with an `id`. Replace `ID` with that value.
A GET returns `404` until the file exists. Retry just the GET while the
subscriber runs.

```bash
curl "$url/ID"
# order_id,total_cents
# 1001,2499
# 1002,1500
```

## How it works

[main.py](main.py) passes the Starlette ASGI app to `encore.run(app)`, which
also starts the [Pub/Sub](https://encore.dev/docs/py/primitives/pubsub)
subscription. Each request gets a new export ID. If the same message is
delivered twice, `if_not_exists=True` preserves the first file.
[The tests](test_exports.py) control delivery and check both cases.

Use synthetic data locally. The service has no public gateway routes.
Before exporting real orders, authenticate callers and check access to the
data on both routes. A private bucket alone doesn't protect the download API.
