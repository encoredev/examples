import { randomUUID } from "node:crypto";
import { run } from "@encore.dev/sdk";
import { secret } from "@encore.dev/sdk/config";
import { Subscription, Topic } from "@encore.dev/sdk/pubsub";
import express from "express";
import helmet from "helmet";
import { Resend } from "resend";
import { sendTestEmail } from "./send.ts";

// A sending key from https://resend.com/api-keys. Leave it unset to try the app offline.
const resendAPIKey = secret("ResendAPIKey");
const key = resendAPIKey().trim();
const resend = key ? new Resend(key) : undefined;
const missingKey = "Set email.ResendAPIKey and restart the service";

const emails = new Topic<{ requestId: string }>("emails", {
  deliveryGuarantee: "at-least-once",
});

new Subscription(emails, "send-email", {
  handler: async ({ data }) => {
    if (!resend) throw new Error(missingKey);
    // Let failures propagate so Pub/Sub can retry this job with the same key.
    const id = await sendTestEmail(resend.emails, data.requestId);
    console.log("Resend email accepted", { requestId: data.requestId, id });
  },
});

const app = express();
app.use(helmet());
app.get("/health", (_req, res) => {
  res.sendStatus(204);
});

app.post("/send", async (_req, res) => {
  if (!resend) {
    res.status(503).json({ error: missingKey });
    return;
  }
  try {
    const id = await sendTestEmail(resend.emails);
    res.json({ id });
  } catch {
    res.status(502).json({ error: "Email request failed" });
  }
});

app.post("/queue", async (_req, res) => {
  if (!resend) {
    res.status(503).json({ error: missingKey });
    return;
  }
  const requestId = randomUUID();
  try {
    await emails.publish({ requestId });
    res.status(202).json({ requestId });
  } catch {
    res.status(503).json({ error: "Could not queue email" });
  }
});

await run(app);
