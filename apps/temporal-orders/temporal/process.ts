import type * as activities from "./activities.ts";
import type { Order } from "./order.ts";

export async function processOrder(order: Order, steps: typeof activities) {
  const { orderId } = order;
  await steps.createOrder(order);
  await steps.checkInventory(order);
  const paymentId = await steps.processPayment(order);
  let trackingId: string;
  try {
    trackingId = await steps.shipOrder(order);
  } catch {
    // At this point Temporal has exhausted the shipping Activity's retries.
    await steps.refundPayment(paymentId);
    await steps.saveStatus(orderId, "refunded", paymentId);
    return { orderId, status: "failed", paymentId, error: "Shipping failed, payment refunded" };
  }

  await steps.saveStatus(orderId, "completed", paymentId);
  try {
    await steps.sendConfirmationEmail(orderId, trackingId);
  } catch {
    // A failed notification should not reverse a successful shipment.
  }
  return { orderId, status: "completed", paymentId, trackingId };
}
