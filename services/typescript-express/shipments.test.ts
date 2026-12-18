import "@encore.dev/sdk/testing/node";
import assert from "node:assert/strict";
import { once } from "node:events";
import { test, type TestContext } from "node:test";
import { deliver, published } from "@encore.dev/sdk/testing";
import { app, recordShipment, shipped } from "./app.ts";

async function startAPI(t: TestContext) {
  const server = app.listen(0, "127.0.0.1");
  t.after(() => server[Symbol.asyncDispose]());
  await once(server, "listening");
  const address = server.address();
  assert(address && typeof address === "object");
  return `http://127.0.0.1:${address.port}/{{name}}/shipments`;
}

test("a repeated notification preserves the first shipment record", async (t) => {
  const url = (await startAPI(t)) + "/order-1001";
  assert.equal((await fetch(url, { method: "POST" })).status, 202);
  assert.deepEqual(published(shipped)[0].data, { id: "order-1001" });
  assert.equal((await fetch(url)).status, 404);

  assert.equal(await deliver(recordShipment), 1);
  const response = await fetch(url);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.equal(response.headers.has("x-powered-by"), false);
  const first = await response.json();
  assert.equal(first.id, "order-1001");
  assert.ok(first.recorded_at);

  assert.equal((await fetch(url, { method: "POST" })).status, 202);
  assert.equal(await deliver(recordShipment), 1);
  const repeated = await fetch(url);
  assert.deepEqual(await repeated.json(), first);
});

test("an invalid shipment ID publishes nothing", async (t) => {
  const url = (await startAPI(t)) + "/bad%20id";
  const response = await fetch(url, { method: "POST" });
  assert.equal(response.status, 400);
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.equal(published(shipped).length, 0);
});
