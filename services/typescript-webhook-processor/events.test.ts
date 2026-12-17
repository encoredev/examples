import { deliver, published } from "@encore.dev/sdk/testing";
import { expect, test } from "bun:test";
import {
  db,
  listEvents,
  listNotifications,
  notifyImportant,
  processEvents,
  storeEvent,
  storeNotification,
  webhooks,
} from "./events";
import { receive } from "./receive";

async function queueRelease() {
  const request = new Request("http://localhost/{{name}}/webhooks/demo", {
    method: "POST",
    body: JSON.stringify({ event: "release", version: "1.0" }),
  });
  const response = await receive(request, "demo");
  expect(response.status).toBe(200);
}

test("a failed insert can be retried independently of the notification", async () => {
  await queueRelease();

  // Reserve the first serial ID in this test's fresh database. Postgres
  // rejects the first insert but advances the sequence, so a retry can write.
  await db.exec`
    INSERT INTO webhook_events (id, message_id, source, event_type, payload, received_at)
    VALUES (1, 'reserved', 'demo', 'reserved', '{}', NOW())
  `;
  await expect(deliver(processEvents)).rejects.toMatchObject({ sqlState: "23505" });
  expect(await deliver(notifyImportant)).toBe(1);

  await db.exec`DELETE FROM webhook_events WHERE message_id = 'reserved'`;
  expect(await listEvents()).toHaveLength(0);
  expect(await deliver(processEvents)).toBe(1);
  expect(await listEvents()).toMatchObject([{ payload: { version: "1.0" } }]);
  expect(await listNotifications()).toHaveLength(1);
});

test("redelivery after a committed write leaves one row per subscription", async () => {
  await queueRelease();
  const [message] = published(webhooks);

  // Simulate each handler committing before the broker sees its acknowledgement.
  await storeEvent(message);
  await storeNotification(message);
  expect(await deliver(processEvents)).toBe(1);
  expect(await deliver(notifyImportant)).toBe(1);
  expect(await listEvents()).toHaveLength(1);
  expect(await listNotifications()).toHaveLength(1);
});

test("separate requests with the same body publish distinct messages", async () => {
  await queueRelease();
  await queueRelease();
  expect(await deliver(processEvents)).toBe(2);
  expect(await deliver(notifyImportant)).toBe(2);
  expect(await listEvents()).toHaveLength(2);
  expect(await listNotifications()).toHaveLength(2);
});
