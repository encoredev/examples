import { run } from "@encore.dev/sdk";
import { secret } from "@encore.dev/sdk/config";
import { createApp } from "./app.ts";

/** Organization access token with checkouts:write from Polar settings. */
const accessToken = secret("POLAR_ACCESS_TOKEN");
/** ID from the product page in the same Polar organization. */
const productId = secret("POLAR_PRODUCT_ID");
/** Signing secret from polar webhook listen or the deployed Polar endpoint. */
const webhookSecret = secret("POLAR_WEBHOOK_SECRET");
/** Use sandbox for testing. Set production explicitly for live checkout. */
const mode = secret("POLAR_MODE");
/** Full URL of the confirmation page on this environment's gateway. */
const successURL = secret("POLAR_SUCCESS_URL");

await run(
  createApp({
    accessToken: accessToken(),
    productId: productId(),
    webhookSecret: webhookSecret(),
    mode: mode(),
    successURL: successURL(),
  }),
);
