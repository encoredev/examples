import { test } from "bun:test";
import assert from "node:assert/strict";
import { estimate } from "./estimate.ts";

const target = { workspaceId: "ws_demo", projectId: "prj_demo", environment: "development", job: "report" };
const version = {
  id: "ver_" + "1".repeat(32), name: target.job, active: true, timeoutSeconds: 120, maxAttempts: 2,
};

function fixture() {
  const identity = { ...target, scopes: ["read"] };
  const job = { name: target.job, activeVersionId: version.id, versions: [version] };
  const quote = { reservedSeconds: 360, maxCreditMicroUsd: 36000 };
  const usage = { availableSeconds: 360, remainingProjectSeconds: 359 };
  const calls: string[] = [];
  async function send(url: string, init: RequestInit) {
    calls.push(init.method + " " + url);
    assert.equal(new Headers(init.headers).get("Authorization"), "Bearer test");
    assert.equal(init.redirect, "error");
    switch (url) {
      case "https://primitivesystems.dev/v1/me": return Response.json(identity);
      case "https://primitivesystems.dev/v1/jobs": return Response.json({ items: [job] });
      case "https://primitivesystems.dev/v1/usage": return Response.json(usage);
      case "https://primitivesystems.dev/v1/estimates":
        assert.deepEqual(JSON.parse(String(init.body)), { timeoutSeconds: 120, maxAttempts: 2 });
        return Response.json(quote);
      default: throw new Error("Unexpected request");
    }
  }
  return { identity, job, quote, usage, calls, send };
}

test("quotes the active version without starting it and checks both limits", async () => {
  const { calls, send, usage } = fixture();
  const response = await estimate(target, "test", send);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Cache-Control"), "private, no-store");
  assert.deepEqual(await response.json(), {
    job: "report", versionId: version.id, reservedSeconds: 360, maxCreditMicroUsd: 36000,
    withinWorkspaceAllowance: true, withinProjectBudget: false,
  });
  assert.deepEqual(calls, [
    "GET https://primitivesystems.dev/v1/me", "GET https://primitivesystems.dev/v1/jobs",
    "POST https://primitivesystems.dev/v1/estimates", "GET https://primitivesystems.dev/v1/usage",
  ]);
  usage.availableSeconds = 359;
  usage.remainingProjectSeconds = 360;
  const second = await estimate(target, "test", send);
  const result = await second.json() as Record<string, unknown>;
  assert.equal(result.withinWorkspaceAllowance, false);
  assert.equal(result.withinProjectBudget, true);
});

test("a missing key, extra scope or wrong project stops before listing jobs", async () => {
  const { calls, identity, send } = fixture();
  assert.equal((await estimate(target, "", send)).status, 503);
  assert.equal(calls.length, 0);
  identity.scopes = ["read", "run"];
  assert.equal((await estimate(target, "test", send)).status, 503);
  identity.scopes = ["read"];
  identity.projectId = "another";
  assert.equal((await estimate(target, "test", send)).status, 503);
  assert.deepEqual(calls, Array(2).fill("GET https://primitivesystems.dev/v1/me"));
});

test("no visible active version or inconsistent reservation gives no budget decision", async () => {
  const { calls, job, quote, send } = fixture();
  job.versions = [];
  assert.equal((await estimate(target, "test", send)).status, 409);
  assert.equal(calls.length, 2);
  job.versions = [version];
  quote.reservedSeconds = 240;
  assert.equal((await estimate(target, "test", send)).status, 502);
});
