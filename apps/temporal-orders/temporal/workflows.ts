import { proxyActivities } from "@temporalio/workflow";
import type * as activities from "./activities.ts";
import type { Order } from "./order.ts";
import { processOrder } from "./process.ts";

const steps = proxyActivities<typeof activities>({
  startToCloseTimeout: "30s",
  retry: { maximumAttempts: 3, initialInterval: "1s", backoffCoefficient: 2 },
});

export async function orderProcessingWorkflow(order: Order) {
  return processOrder(order, steps);
}
