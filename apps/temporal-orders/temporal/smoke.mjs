// Run only against the local demo. Both requests persist test orders.
import assert from "node:assert/strict";
import { setTimeout as sleep } from "node:timers/promises";

const base = "http://localhost:4000/api/orders";

async function submit(path, productId, expected) {
  const response = await fetch(base + path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      userId: "demo",
      items: [{ productId, quantity: 1 }],
      totalAmount: 10,
    }),
    signal: AbortSignal.timeout(60000),
  });
  assert.equal(response.status, expected);
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.equal(response.headers.has("x-powered-by"), false);
  return response.json();
}

const success = await submit("", "prod_1", 200);
assert.equal(success.status, "completed");
assert.ok(success.trackingId);

const { workflowId } = await submit("/async", "fail-shipping", 202);
assert.ok(workflowId);
const deadline = Date.now() + 60000;
for (;;) {
  const response = await fetch(`${base}/${workflowId}`, { signal: AbortSignal.timeout(10000) });
  assert.equal(response.status, 200);
  const { status, result } = await response.json();
  if (status === "COMPLETED") {
    assert.equal(result.orderId, workflowId);
    assert.equal(result.status, "failed");
    assert.equal(result.error, "Shipping failed, payment refunded");
    console.log("Shipped", success.orderId, "and refunded", workflowId);
    break;
  }
  assert.equal(status, "RUNNING");
  assert.ok(Date.now() < deadline, "Refund workflow timed out");
  await sleep(500);
}
