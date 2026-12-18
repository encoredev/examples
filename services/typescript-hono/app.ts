import { randomUUID } from "node:crypto";
import { Database } from "@encore.dev/sdk/storage/redis";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";

export const drafts = new Database("{{kebab}}-drafts");
export const app = new Hono().basePath("/{{name}}");

app.post("/drafts", bodyLimit({ maxSize: 4096 }), async (c) => {
  const text = await c.req.text();
  if (!text.trim()) return c.json({ error: "Write a draft first" }, 400);

  const id = randomUUID();
  // Store the text and set its expiry in a single Redis command.
  await drafts.string.setEx(`draft:${id}`, text, 600);
  return c.json({ id }, 201);
});

app.get("/drafts/:id", async (c) => {
  const text = await drafts.string.get(`draft:${c.req.param("id")}`).text();
  c.header("Cache-Control", "no-store");
  if (text === null) return c.notFound();
  return c.text(text);
});
