import { createPolar, webhooks } from "@polar-sh/sdk/2026-10";
import express from "express";
import helmet from "helmet";

interface PaymentSettings {
  accessToken: string;
  productId: string;
  webhookSecret: string;
  mode: string;
  successURL: string;
}

export function createApp(settings: PaymentSettings) {
  const app = express();
  app.use(helmet());
  const { accessToken, productId, webhookSecret, successURL } = settings;
  const environment = settings.mode || "sandbox";

  app.get("/checkout", async (_req, res) => {
    res.set("Cache-Control", "no-store");
    if (environment !== "sandbox" && environment !== "production") {
      res.status(503).send("Set POLAR_MODE to sandbox or production.");
      return;
    }
    if (!accessToken || !productId || !successURL || !webhookSecret.trim()) {
      res
        .status(503)
        .send(
          "Configure POLAR_ACCESS_TOKEN, POLAR_PRODUCT_ID, POLAR_SUCCESS_URL and POLAR_WEBHOOK_SECRET.",
        );
      return;
    }
    const polar = createPolar({ accessToken, environment });
    try {
      // Take the product and redirect URL from the server, never from the browser.
      const checkout = await polar.checkouts.create({
        products: [productId],
        success_url: successURL,
      });
      res.redirect(302, checkout.url);
    } catch {
      res.status(502).send("Could not create a Polar checkout.");
    }
  });

  app.get("/confirmation", (_req, res) => {
    // Anyone can visit this URL. Only a verified order.paid event proves payment.
    res.type("text").send("Thanks. You can close this tab.");
  });

  // Keep this handler ahead of any express.json() middleware. Polar signs the raw body.
  app.post("/webhooks/polar", express.raw({ type: "application/json" }), async (req, res) => {
    if (!webhookSecret.trim()) {
      res.status(503).send("Set POLAR_WEBHOOK_SECRET.");
      return;
    }
    if (!Buffer.isBuffer(req.body)) {
      res.sendStatus(400);
      return;
    }
    try {
      const event = await webhooks.validateEvent(
        req.body,
        {
          "webhook-id": req.header("webhook-id") ?? "",
          "webhook-timestamp": req.header("webhook-timestamp") ?? "",
          "webhook-signature": req.header("webhook-signature") ?? "",
        },
        webhookSecret,
      );
      if (event.type === "order.paid") {
        console.log("Order paid", event.data.id);
      } else if (event.type === "customer.state_changed") {
        console.log("Customer state changed", event.data.id);
      }
      res.sendStatus(202);
    } catch (error) {
      if (error instanceof webhooks.PolarWebhookVerificationError) {
        res.sendStatus(403);
      } else if (error instanceof webhooks.PolarWebhookUnknownTypeError) {
        // The SDK verifies the signature before checking the event type.
        res.sendStatus(202);
      } else if (error instanceof webhooks.PolarWebhookError) {
        res.sendStatus(400);
      } else {
        throw error;
      }
    }
  });

  return app;
}
