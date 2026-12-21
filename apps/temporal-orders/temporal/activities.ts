import { serviceClient } from "@encore.dev/sdk/clients";
import { log } from "@temporalio/activity";
import type { Order } from "./order.ts";

const orders = serviceClient("orders");

async function post(path: string, data: unknown) {
  const response = await orders.fetch(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error(`Order store returned ${response.status}`);
}

export async function createOrder(order: Order) {
  await post("/orders", order);
}

export async function checkInventory(order: Order) {
  log.info("Checking inventory", { orderId: order.orderId });
}

// Stable IDs make it easy to correlate retries. A real provider needs an
// idempotency key and a price computed from a trusted product catalog.
export async function processPayment(order: Order) {
  log.info("Simulating payment", { orderId: order.orderId });
  return `payment_${order.orderId}`;
}

export async function shipOrder(order: Order) {
  if (order.items.some(item => item.productId === "fail-shipping")) {
    throw new Error("Simulated shipping outage");
  }
  return `tracking_${order.orderId}`;
}

export async function refundPayment(paymentId: string) {
  log.info("Simulating refund", { paymentId });
}

export async function saveStatus(orderId: string, status: "completed" | "refunded", paymentId: string) {
  await post(`/orders/${orderId}/status`, { status, paymentId });
}

export async function sendConfirmationEmail(orderId: string, trackingId: string) {
  log.info("Simulating confirmation email", { orderId, trackingId });
}
