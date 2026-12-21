# FastAPI with Postgres and a background queue

A customer requests a receipt for a paid order. The FastAPI route looks up the
amount in Postgres, publishes a job and returns `202 Accepted`. A Pub/Sub subscriber
saves the receipt in the background. The customer can then fetch it with a GET.

The [route and subscriber](orders/main.py) run in one Python service.
The [migration](orders/migrations/1_create_orders.up.sql) creates the tables and
adds a sample order for $24.99. Only the subscriber writes receipts.

## Run locally

Install the [Encore CLI v2](https://encore.dev/docs/installation) and
[uv](https://docs.astral.sh/uv/getting-started/installation/). The service uses
Python 3.14. You can run it without Docker or cloud credentials.

If you're reading this on GitHub, create the app outside an existing Encore app.

```bash
encore app new receipt-demo --template fastapi-postgres-queue
cd receipt-demo
```

From the app root, run the tests and start the service.

```bash
encore test
encore run
```

In another terminal, queue a receipt for order 1001. Use the port printed by
`encore run` if it differs from 4000.

```bash
curl -i -X POST http://api.localhost:4000/orders/1001/receipt
```

A `202` response with a `message_id` means the broker accepted the job. Fetch
the receipt once the subscriber has written it. If you get a `404` while the
job is pending, repeat the GET.

```bash
curl http://api.localhost:4000/orders/1001/receipt
```

Look for `"order_id":1001`, `"paid_cents":2499` and a `created_at` timestamp.
Repeat both requests and check that the timestamp stays the same. Stop the
local session with `encore run stop`.

## What happens on a retry?

A database error escapes the handler so the broker can retry. If the first
delivery committed but the acknowledgement was lost, Postgres keeps the
original receipt. The primary key is the order ID, so `ON CONFLICT DO NOTHING`
also covers two requests with different message IDs for the same order.

The [tests](orders/test_receipts.py) use isolated Postgres databases.
`testing.deliver` lets the test trigger delivery, observe a failed write,
restore the missing order and retry the same job. During `encore run`, the
broker delivers messages automatically.

## Deploy to your own cloud

The demo gateway exposes both routes without authentication. Use sample data
only. Before accepting real orders, authenticate callers and check that each
order belongs to the caller.

Follow the [AWS walkthrough](https://encore.dev/docs/platform/deploy/aws) to
deploy FastAPI in your account with RDS for PostgreSQL, an SNS topic and an
SQS queue for the subscription. In a [Google Cloud project](https://encore.dev/docs/platform/deploy/gcp),
the same declarations use Cloud SQL and Pub/Sub. Managed deployment to your
cloud requires a [paid plan](https://encore.dev/pricing) plus cloud provider charges.

Already have a FastAPI app? [Add a background job to an existing route](https://encore.dev/docs/guides/fastapi-background-jobs)
and keep your current order lookup.
