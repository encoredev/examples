import { run } from "@encore.dev/sdk";
import { Database } from "@encore.dev/sdk/storage/postgres";
import express from "express";
import helmet from "helmet";

const db = new Database("orders", { migrations: "./migrations" });
const app = express();
app.use(helmet());
app.use(express.json({ limit: "64kb" }));

// Activity retries can repeat a write after the database has committed it.
app.post("/orders", async (req, res) => {
  const { orderId, userId, items, totalAmount } = req.body ?? {};
  if (!orderId || !userId || !Array.isArray(items) || !(totalAmount > 0)) {
    res.sendStatus(400);
    return;
  }
  await db.exec`
    INSERT INTO orders (id, user_id, items, total_amount)
    VALUES (${orderId}, ${userId}, ${JSON.stringify(items)}::jsonb, ${totalAmount})
    ON CONFLICT (id) DO NOTHING
  `;
  res.sendStatus(204);
});

app.post("/orders/:id/status", async (req, res) => {
  const { status, paymentId } = req.body ?? {};
  if (!["completed", "refunded"].includes(status) || !paymentId) {
    res.sendStatus(400);
    return;
  }
  const result = await db.exec`
    UPDATE orders SET status = ${status}, payment_id = ${paymentId}
    WHERE id = ${req.params.id} AND status IN ('pending', ${status})
  `;
  res.sendStatus(result.rowsAffected === 1n ? 204 : 409);
});

await run(app);
