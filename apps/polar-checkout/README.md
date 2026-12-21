# Polar checkout and signed webhooks

Run a checkout backend locally, then deploy it to your own AWS account or Google Cloud
project. Express creates the checkout and receives signed webhooks. The Encore Cloud
SDK runs the service, routes requests through the `api` gateway and manages secrets.
The [Polar TypeScript SDK](https://polar.sh/docs/integrate/sdk/typescript) uses API
version `2026-10`.

## Run locally

Install the [Encore CLI v2](https://encore.dev/docs/installation) and Node.js 22.18+
with npm. Start in an empty parent directory. If you already generated this app,
run only the last command from its root.

```bash
encore app new my-shop --template polar-checkout
cd my-shop
encore run
```

In another terminal, try the routes before adding Polar credentials.

```bash
curl -i http://localhost:4000/api/confirmation
curl -i http://localhost:4000/api/checkout
curl -i http://localhost:4000/api/webhooks/polar \
  -H 'Content-Type: application/json' -d '{}'
```

Expect `200` for the confirmation page and `503` for both unconfigured integrations.
The local proxy strips `/api` before forwarding to Express. If Encore prints another
port, use that port throughout this guide. Stop the app before setting secrets.

From the app root, check the handlers without an account or network calls. The tests
mock checkout requests and use the Polar SDK to verify locally signed messages.

```bash
npm --prefix payments run typecheck
npm --prefix payments test
```

## Try a sandbox checkout

1. In the [Polar sandbox](https://sandbox.polar.sh), create an organization and a
   [one-time product](https://polar.sh/docs/concepts/products) with a fixed price above
   zero. Copy the product ID. In that organization, create an
   [access token](https://polar.sh/docs/integrate/oat) with `checkouts:write`.
2. Install the [Polar CLI](https://polar.sh/docs/integrate/cli/introduction), sign in to
   that sandbox organization and leave the [webhook listener](https://polar.sh/docs/integrate/cli/webhooks)
   running. It prints a signing secret.

   ```bash
   polar auth login --sandbox
   polar webhook listen http://localhost:4000/api/webhooks/polar
   ```

3. In a second terminal at the app root, enter the token, product ID and listener
   secret at the three prompts. The values stay in the Git-ignored `secrets.user.toml`.

   ```bash
   printf %s sandbox | encore secret set payments.POLAR_MODE
   printf %s http://localhost:4000/api/confirmation | encore secret set payments.POLAR_SUCCESS_URL
   encore secret set payments.POLAR_ACCESS_TOKEN
   encore secret set payments.POLAR_PRODUCT_ID
   encore secret set payments.POLAR_WEBHOOK_SECRET
   encore run
   ```

4. In a third terminal, repeat the unsigned POST. It should now return `403`. Then
   send a signed sample event and look for `202` in the listener and `Order paid`
   with an order ID in the service logs.

   ```bash
   curl -i http://localhost:4000/api/webhooks/polar \
     -H 'Content-Type: application/json' -d '{}'
   polar webhook trigger order.paid --seed 42
   ```

5. Open [the checkout](http://localhost:4000/api/checkout) in a browser. Use a
   [sandbox test card](https://polar.sh/docs/integrate/sandbox#test-payments). You should
   return to `/api/confirmation`. Compare the order ID in the logs with the new order
   in the sandbox dashboard.

## Add Polar to your own app

The Encore Cloud SDK works with [your existing API framework](https://encore.dev/docs/frameworks).
If you already use Polar, you can reuse your checkout logic and webhook handlers.
In Express, replace `app.listen(...)` with `await run(app)` from `@encore.dev/sdk`
and expose your existing paths in the [gateway configuration](payments/encore.service.json).

If you're adding Polar to an Express app, reuse the [checkout and webhook logic](payments/app.ts)
and [secret declarations](payments/server.ts). Register the webhook handler before
any JSON parser so Polar can verify the signature against the original request body.

The sample only logs IDs. Anyone can visit `/confirmation`. Before granting access,
associate the checkout with an authenticated customer, verify the purchased product
on the signed `order.paid` event and record fulfillment by order ID in durable storage
so [retries](https://polar.sh/docs/integrate/webhooks/delivery) cannot grant access twice.

## Deploy to AWS or Google Cloud

The Encore Platform provisions the compute, networking and permissions for the
payments service in your AWS account or Google Cloud project. It gives you a
public HTTPS URL for Polar webhooks. You don't need to set up a server or load
balancer yourself.

If Terraform already manages your storefront and database, you can
[deploy the payments service alongside them](https://encore.dev/docs/platform/migration/from-iac).
Your existing infrastructure stays under Terraform management. If a webhook
needs to update a private database, give the service network access and provide
the connection details through a secret.

Production checkouts charge real money. Finish the sandbox checks first.
[Deploying to your own cloud](https://encore.dev/docs/platform/deploy/own-cloud)
requires a paid Encore plan and incurs provider charges.

1. Push your app to GitHub. From the app root, run `encore auth login`, then
   `encore platform link --github` if the app isn't already linked.
2. In the [Encore dashboard](https://app.encore.dev), connect your
   [AWS account](https://encore.dev/docs/platform/deploy/aws) or
   [Google Cloud project](https://encore.dev/docs/platform/deploy/gcp).
   Create an environment named `production` with manual deployment. Copy its
   `api` gateway URL.
3. In your production Polar organization, create a product and a separate access
   token. Register a [webhook endpoint](https://polar.sh/docs/integrate/webhooks/endpoints)
   at `https://<gateway-host>/webhooks/polar` with format **Raw**, version `2026-10`,
   and events `order.paid` and `customer.state_changed`. Copy the endpoint signing secret.
4. Enter the production token, product ID, endpoint signing secret and
   `https://<gateway-host>/confirmation` at the prompts. Replace `<gateway-host>`
   with your gateway host in both URLs. Omit the local `/api` prefix.

   ```bash
   printf %s production | encore secret set --env production payments.POLAR_MODE
   encore secret set --env production payments.POLAR_ACCESS_TOKEN
   encore secret set --env production payments.POLAR_PRODUCT_ID
   encore secret set --env production payments.POLAR_WEBHOOK_SECRET
   encore secret set --env production payments.POLAR_SUCCESS_URL
   ```

5. Commit the changes from linking, push and deploy that commit to `production`
   in the dashboard. Check `/confirmation` on your deployed gateway. After the first
   payment, check that the delivery in Polar returned `202` and the logged order ID matches.
