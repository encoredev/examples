# Order processing with Temporal and Encore

Submit an order to an Express API, then let a Temporal Workflow coordinate inventory,
payment, shipping and a confirmation email. Force shipping to fail and watch the
Workflow compensate by refunding the payment. Payments, shipping and email are
simulated. The Workflow runs on Temporal and orders are stored in PostgreSQL.

[Follow the tutorial](https://encore.dev/blog/temporal-tutorial) to build the app
step by step, or start with this template. You'll need the [Encore CLI v2](https://encore.dev/docs/installation),
[Temporal CLI](https://docs.temporal.io/cli), Node.js 22.18+ and npm. No cloud
account or Docker daemon is needed locally.

## Start the app

Start a Temporal development server in its own terminal. It serves the default
namespace on port 7233 and the [Temporal Web UI](http://localhost:8233) on port 8233.

```sh
temporal server start-dev
```

In a second terminal, create an app from the template. If you already created it,
run only `encore run` from the generated app directory.

```sh
encore app new my-orders --template temporal-orders
cd my-orders
encore run
```

Encore starts the `api` gateway, both Express services, the Temporal Worker and
local PostgreSQL. It applies the migration in `orders/migrations`. Use the port
printed by Encore if it differs from 4000.

## Ship an order

Send this request from a third terminal. It waits for the Workflow and returns
`status: "completed"`, a payment ID and a tracking ID.

```sh
curl -i http://localhost:4000/api/orders \
  -H 'Content-Type: application/json' \
  -d '{"userId":"user_123","items":[{"productId":"prod_1","quantity":2}],"totalAmount":49.99}'
```

The `/api` prefix selects the local gateway. Express receives `POST /orders`.
Open the Temporal Web UI and find the execution by its order ID. The local
Encore dashboard shows the HTTP requests and the data stored by the private
`orders` service.

## Trigger a refund

The `fail-shipping` product makes each shipping attempt fail. Use the async
route to get a Workflow ID immediately.

```sh
curl -i http://localhost:4000/api/orders/async \
  -H 'Content-Type: application/json' \
  -d '{"userId":"user_123","items":[{"productId":"fail-shipping","quantity":1}],"totalAmount":29.99}'
```

Copy the `workflowId` from the `202` response and check its status.

```sh
curl http://localhost:4000/api/orders/REPLACE_WITH_WORKFLOW_ID
```

After three shipping attempts, the Workflow refunds the payment. Its execution
status is `COMPLETED` because the Workflow handled the error. The order's
`result.status` is `failed` and its database status is `refunded`. You can also
send either product to the synchronous route.

Run `encore postgres shell --database orders` from the app root to check both rows.

```sql
SELECT id, status, payment_id FROM orders ORDER BY created_at DESC LIMIT 10;
```

## How it works

- [temporal/index.ts](temporal/index.ts) serves the three Express endpoints.
  It starts and inspects Workflows with a Temporal Client.
- [temporal/worker.ts](temporal/worker.ts) is a separate process of that service.
  It polls the `orders` task queue. The Worker and Client share [connection settings](temporal/connection.ts).
- [temporal/workflows.ts](temporal/workflows.ts) sets a three-attempt Activity
  retry policy. [process.ts](temporal/process.ts) handles the refund only when
  shipping fails. A failed confirmation email leaves the shipment intact.
- [temporal/activities.ts](temporal/activities.ts) calls [orders/index.ts](orders/index.ts)
  through the Encore service client. The private service uses the order ID as a
  primary key to make repeated writes safe.

## Check the example

From the generated app root, check both services and run the offline tests.

```sh
npm --prefix orders run typecheck
npm --prefix temporal run typecheck
npm --prefix temporal test
```

With both servers running on the default ports, `npm --prefix temporal run smoke`
submits two local orders and checks the success and refund paths.

## Start a Workflow from your existing API

The Encore Cloud SDK works with [your existing API framework](https://encore.dev/docs/frameworks).
This example uses Express, but you can call the [Temporal Client](temporal/index.ts)
from your own order handler and keep your routing, authentication and validation.
In Express, replace `app.listen(...)` with `await run(app)` to start the server
with Encore. The Worker runs in a separate process.

## Deploy a private demo to AWS or Google Cloud

The Encore Platform provisions compute for the API, Worker and orders service
in your AWS account or Google Cloud project. It also creates the Postgres database
declared in [`orders/index.ts`](orders/index.ts), for example on Amazon RDS or
Cloud SQL. You supply the Temporal Service that coordinates the Workflows.

If you already run a storefront, you can
[deploy the order processing services alongside it](https://encore.dev/docs/platform/migration/from-iac).
Your storefront and inventory database can stay under Terraform management.
Encore provisions a separate database for orders.

For this template, create a dedicated [Temporal Cloud namespace](https://docs.temporal.io/cloud)
and a service account API key with access to it. Each deployment should have
its own namespace so Workers in different environments never share orders.
The deployed Client and Worker use TLS and the same API key.

1. From the app root, run `encore auth login` and `encore platform link` if
   the app is unlinked. Connect the Git repository you intend to deploy.
2. Connect [AWS](https://encore.dev/docs/platform/deploy/aws) or
   [Google Cloud](https://encore.dev/docs/platform/deploy/gcp). Create an
   environment named `demo` with manual deployment. Choose compute that
   keeps a Worker running. Your cloud account and Temporal Cloud may incur charges.
3. Enter the namespace endpoint (host and port), full namespace name and API
   key at the first three prompts. Use a separate, random bearer token at the
   last prompt to protect the deployed demo.

```sh
encore secret set --env demo temporal.TemporalAddress
encore secret set --env demo temporal.TemporalNamespace
encore secret set --env demo temporal.TemporalApiKey
encore secret set --env demo temporal.OrderApiToken
```

Commit the application files and lockfiles, push the branch to the linked
repository and deploy the commit. Repeat the requests against the deployed
gateway URL using `/orders` without the local `/api` prefix. Include
`-H "Authorization: Bearer $ORDER_API_TOKEN"` with the demo token loaded into
your shell.

Use synthetic data. Before handling real orders, authenticate each user, enforce
ownership, compute prices server-side and use idempotency keys for provider calls.
