import "@encore.dev/sdk/testing/node";
import "reflect-metadata";
import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { deliver, published } from "@encore.dev/sdk/testing";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module.js";
import { countWords, uploaded } from "./notes.js";

async function startAPI(t: TestContext) {
  const app = await NestFactory.create(AppModule, { logger: false });
  t.after(() => app.close());
  await app.listen(0, "127.0.0.1");
  return (await app.getUrl()) + "/{{name}}/notes";
}

function upload(url: string, file: Blob) {
  const body = new FormData();
  body.append("file", file, "note.txt");
  return fetch(url, { method: "POST", body });
}

test("the subscriber reads the uploaded file and stores the word count", async (t) => {
  const url = await startAPI(t);
  const file = new Blob(["Pack  with\ncare"], { type: "text/plain" });
  const response = await upload(url, file);
  assert.equal(response.status, 202);
  const { digest } = await response.json();
  assert.deepEqual(published(uploaded)[0].data, { digest });
  assert.equal((await fetch(`${url}/${digest}`)).status, 404);

  assert.equal(await deliver(countWords), 1);
  const result = await fetch(`${url}/${digest}`);
  assert.deepEqual(await result.json(), { words: 3 });

  const repeated = await upload(url, file);
  assert.equal(repeated.status, 202);
  assert.deepEqual(await repeated.json(), { digest });
  assert.equal(await deliver(countWords), 1);
});

test("missing, oversized and invalid UTF-8 files publish nothing", async (t) => {
  const url = await startAPI(t);
  const invalid = new Blob([new Uint8Array([0xff])], { type: "text/plain" });
  const large = new Blob(["x".repeat(64 * 1024 + 1)], { type: "text/plain" });
  assert.equal((await fetch(url, { method: "POST" })).status, 400);
  assert.equal((await upload(url, large)).status, 413);
  assert.equal((await upload(url, invalid)).status, 400);
  assert.equal(published(uploaded).length, 0);
});
