import "@encore.dev/sdk/testing/node";
import assert from "node:assert/strict";
import { test } from "node:test";
import { app, drafts } from "./app.ts";

const path = "/{{name}}/drafts";

test("a draft has a ten-minute time to live", async () => {
  const saved = await app.request(path, { method: "POST", body: "Ship on Friday" });
  assert.equal(saved.status, 201);
  const { id } = await saved.json();
  const ttl = await drafts.generic.ttl(`draft:${id}`);
  assert.ok(ttl > 0 && ttl <= 600);

  const result = await app.request(`${path}/${id}`);
  assert.equal(result.status, 200);
  assert.equal(await result.text(), "Ship on Friday");

  // Expire the key immediately instead of waiting for ten minutes.
  await drafts.generic.expire(`draft:${id}`, 0);
  assert.equal((await app.request(`${path}/${id}`)).status, 404);
});

test("blank and oversized drafts are rejected", async () => {
  const blank = await app.request(path, { method: "POST", body: "  " });
  assert.equal(blank.status, 400);
  const large = await app.request(path, { method: "POST", body: "a".repeat(4097) });
  assert.equal(large.status, 413);
});
