import assert from "node:assert/strict";
import { test } from "node:test";
import type * as activities from "./activities.ts";
import { parseOrder } from "./order.ts";
import { processOrder } from "./process.ts";

const order = {
  userId: "user_1",
  orderId: "order_1",
  items: [{ productId: "prod_1", quantity: 2 }],
  totalAmount: 49.99,
};

function fakeSteps() {
  const calls: string[] = [];
  const steps: typeof activities = {
    async createOrder() { calls.push("create"); },
    async checkInventory() { calls.push("inventory"); },
    async processPayment() { calls.push("payment"); return "payment_1"; },
    async shipOrder() { calls.push("shipping"); return "tracking_1"; },
    async refundPayment(id) { calls.push(`refund ${id}`); },
    async saveStatus(_, status) { calls.push(status); },
    async sendConfirmationEmail() { calls.push("email"); },
  };
  return { calls, steps };
}

test("validate orders and discard a caller-supplied ID", () => {
  const input = parseOrder(order);
  assert.ok(input);
  assert.ok(!("orderId" in input));
  for (const items of [[], [null], [{ productId: "a", quantity: -1 }]]) {
    assert.equal(parseOrder({ ...order, items }), undefined);
  }
  assert.equal(parseOrder({ ...order, totalAmount: 0 }), undefined);
});

test("successful orders are finalized before sending confirmation", async () => {
  const { calls, steps } = fakeSteps();
  const result = await processOrder(order, steps);
  assert.equal(result.status, "completed");
  assert.deepEqual(calls, ["create", "inventory", "payment", "shipping", "completed", "email"]);
});

test("when shipping retries are exhausted, refund once and skip confirmation", async () => {
  const { calls, steps } = fakeSteps();
  steps.shipOrder = async () => { throw new Error("Shipping unavailable"); };
  const result = await processOrder(order, steps);
  assert.equal(result.status, "failed");
  assert.deepEqual(calls, ["create", "inventory", "payment", "refund payment_1", "refunded"]);
});

test("email failure never reverses shipment", async () => {
  const { calls, steps } = fakeSteps();
  steps.sendConfirmationEmail = async () => { throw new Error("Unavailable"); };
  assert.equal((await processOrder(order, steps)).status, "completed");
  assert.equal(calls.at(-1), "completed");
});
