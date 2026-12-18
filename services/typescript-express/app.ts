import { Subscription, Topic } from "@encore.dev/sdk/pubsub";
import { Database } from "@encore.dev/sdk/storage/postgres";
import express from "express";
import helmet from "helmet";

const db = new Database("{{ident}}", { migrations: "./migrations" });
export const shipped = new Topic<{ id: string }>("{{kebab}}-shipped", {
  deliveryGuarantee: "at-least-once",
});

export const recordShipment = new Subscription(shipped, "{{kebab}}-record-shipment", {
  handler: async ({ data }) => {
    // A warehouse can resend a notification and Pub/Sub can redeliver it.
    // Keep the time we first recorded this shipment in either case.
    await db.exec`
      INSERT INTO shipments (id) VALUES (${data.id})
      ON CONFLICT (id) DO NOTHING`;
  },
});

export const app = express();
app.use(helmet());

app.param("id", (_req, res, next, id: string) => {
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(id)) {
    res.status(400).json({ error: "Invalid shipment ID" });
    return;
  }
  next();
});

app.post("/{{name}}/shipments/:id", async (req, res) => {
  await shipped.publish({ id: req.params.id });
  res.sendStatus(202);
});

app.get("/{{name}}/shipments/:id", async (req, res) => {
  const row = await db.queryRow<{ id: string; recorded_at: Date }>`
    SELECT id, recorded_at FROM shipments WHERE id = ${req.params.id}`;
  if (!row) {
    res.sendStatus(404);
    return;
  }
  res.json(row);
});
