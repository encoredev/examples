import { randomUUID } from "node:crypto";
import { run } from "@encore.dev/sdk";
import { secret } from "@encore.dev/sdk/config";
import { onShutdown } from "@encore.dev/sdk/shutdown";
import { Client, Connection } from "@temporalio/client";
import { WorkflowNotFoundError } from "@temporalio/common";
import express from "express";
import helmet from "helmet";
import { local, namespaceName, options, taskQueue } from "./connection.ts";
import { parseOrder } from "./order.ts";
import type { orderProcessingWorkflow } from "./workflows.ts";

/** Generate a random bearer token to protect the deployed demo API. */
const token = secret("OrderApiToken");
const app = express();
app.use(helmet());
if (!local) {
  const expected = token();
  app.use((req, res, next) => {
    if (!expected || req.get("authorization") !== `Bearer ${expected}`) {
      res.sendStatus(401);
      return;
    }
    next();
  });
}

let client: Promise<Client> | undefined;
function getClient() {
  client ??= Connection.connect(options).then(connection =>
    new Client({ connection, namespace: namespaceName })
  ).catch(error => {
    client = undefined;
    throw error;
  });
  return client;
}
onShutdown(async () => { if (client) await (await client).connection.close(); });

app.use(express.json({ limit: "16kb" }));
app.post(["/orders", "/orders/async"], async (req, res) => {
  const input = parseOrder(req.body);
  if (!input) {
    res.status(400).json({ error: "Provide userId, items and a positive totalAmount" });
    return;
  }
  const orderId = `order_${randomUUID()}`;
  const { workflow } = await getClient();
  const handle = await workflow.start<typeof orderProcessingWorkflow>("orderProcessingWorkflow", {
    taskQueue,
    workflowId: orderId,
    args: [{ ...input, orderId }],
  });
  if (req.path.endsWith("/async")) {
    res.status(202).json({ orderId, workflowId: handle.workflowId });
    return;
  }
  res.json(await handle.result());
});

app.get("/orders/:workflowId", async (req, res) => {
  const { workflowId } = req.params;
  if (!/^order_[a-f0-9-]{36}$/.test(workflowId)) {
    res.sendStatus(404);
    return;
  }
  const client = await getClient();
  const handle = client.workflow.getHandle(workflowId);
  try {
    const { status } = await handle.describe();
    const result = status.name === "COMPLETED" ? await handle.result() : undefined;
    res.json({ workflowId, status: status.name, result });
  } catch (error) {
    if (!(error instanceof WorkflowNotFoundError)) throw error;
    res.sendStatus(404);
  }
});

await run(app);
