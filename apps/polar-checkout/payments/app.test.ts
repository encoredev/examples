import assert from "node:assert/strict";
import { createHmac, randomBytes } from "node:crypto";
import test from "node:test";
import inject from "light-my-request";
import { createApp } from "./app.ts";

const settings = {
  accessToken: "test-only",
  productId: "test-product",
  successURL: "http://localhost:4000/api/confirmation",
  webhookSecret: randomBytes(32).toString("hex"),
  mode: "",
};

test("security headers cover successful responses and errors", async () => {
  const app = createApp({ ...settings, webhookSecret: "" });
  for (const path of ["/confirmation", "/checkout"]) {
    const { headers } = await inject(app, path);
    assert.equal(headers["x-powered-by"], undefined);
    assert.equal(headers["x-content-type-options"], "nosniff");
    assert.match(String(headers["content-security-policy"]), /frame-ancestors 'self'/);
    assert.match(String(headers["strict-transport-security"]), /max-age=[1-9]/);
  }
});

test("the app can start before credentials are configured", async () => {
  const app = createApp({ ...settings, webhookSecret: "", accessToken: "" });
  assert.equal((await inject(app, "/confirmation")).statusCode, 200);
  assert.equal((await inject(app, "/checkout")).statusCode, 503);
  assert.equal((await deliver(app, "{}")).statusCode, 503);
});

test("checkout defaults to sandbox and ignores browser-supplied settings", async (t) => {
  const destination = "https://example.com/checkout";
  const request = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ url: destination }),
  );
  const response = await inject(createApp(settings), "/checkout?product=other&success_url=other");
  assert.equal(response.statusCode, 302);
  assert.equal(response.headers.location, destination);
  const [url, options] = request.mock.calls[0].arguments;
  assert.equal(new URL(String(url)).hostname, "sandbox-api.polar.sh");
  assert.deepEqual(JSON.parse(String(options?.body)), {
    products: [settings.productId],
    success_url: settings.successURL,
  });
});

test("invalid mode and upstream failures cannot redirect the customer", async (t) => {
  const request = t.mock.method(globalThis, "fetch", async () => new Response("", { status: 500 }));
  assert.equal(
    (await inject(createApp({ ...settings, mode: "invalid" }), "/checkout")).statusCode,
    503,
  );
  assert.equal(request.mock.callCount(), 0);
  assert.equal((await inject(createApp(settings), "/checkout")).statusCode, 502);
});

function deliver(
  app: ReturnType<typeof createApp>,
  payload: string,
  headers: Record<string, string> = {},
) {
  return inject(app, {
    method: "POST",
    url: "/webhooks/polar",
    headers: { "content-type": "application/json", ...headers },
    payload,
  });
}

function sign(payload: string, timestamp = Math.floor(Date.now() / 1000)) {
  const id = "test-message";
  const signature = createHmac("sha256", settings.webhookSecret)
    .update(`${id}.${timestamp}.${payload}`)
    .digest("base64");
  return {
    "webhook-id": id,
    "webhook-timestamp": String(timestamp),
    "webhook-signature": `v1,${signature}`,
  };
}

test("only signed, unmodified events reach the order handler", async (t) => {
  const app = createApp(settings);
  const log = t.mock.method(console, "log", () => {});
  const body = '{ "type": "order.paid", "data": { "id": "order_42" } }';
  const headers = sign(body);
  assert.equal((await deliver(app, body)).statusCode, 403);
  assert.equal((await deliver(app, body + " ", headers)).statusCode, 403);
  assert.equal((await deliver(app, body, sign(body, 1))).statusCode, 403);
  assert.equal(log.mock.callCount(), 0);
  assert.equal((await deliver(app, body, headers)).statusCode, 202);
  assert.deepEqual(log.mock.calls[0].arguments, ["Order paid", "order_42"]);
});

test("customer events are logged and signed unknown events are ignored", async (t) => {
  const app = createApp(settings);
  const log = t.mock.method(console, "log", () => {});
  const customer = JSON.stringify({ type: "customer.state_changed", data: { id: "customer_7" } });
  const unknown = JSON.stringify({ type: "future.event" });
  assert.equal((await deliver(app, customer, sign(customer))).statusCode, 202);
  assert.equal((await deliver(app, unknown, sign(unknown))).statusCode, 202);
  assert.equal((await deliver(app, unknown)).statusCode, 403);
  assert.equal(log.mock.callCount(), 1);
  assert.deepEqual(log.mock.calls[0].arguments, ["Customer state changed", "customer_7"]);
});
