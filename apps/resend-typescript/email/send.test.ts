import assert from "node:assert/strict";
import test from "node:test";
import { sendTestEmail } from "./send.ts";

test("send only to Resend's test address and return the email ID", async () => {
  const id = await sendTestEmail({
    async send(message, options) {
      assert.deepEqual(message.to, ["delivered@resend.dev"]);
      assert.equal(options, undefined);
      return { data: { id: "email-id" }, error: null, headers: null };
    },
  });
  assert.equal(id, "email-id");
});

test("reuse the same key for retries but distinguish separate jobs", async () => {
  const keys: (string | undefined)[] = [];
  for (const requestId of ["first", "first", "second"]) {
    await sendTestEmail({
      async send(_message, options) {
        keys.push(options?.idempotencyKey);
        return { data: { id: "email-id" }, error: null, headers: null };
      },
    }, requestId);
  }
  assert.deepEqual(keys, ["email/first", "email/first", "email/second"]);
});

test("a Resend error rejects the job without leaking provider details", async () => {
  await assert.rejects(sendTestEmail({
    async send() {
      return {
        data: null,
        error: { name: "invalid_api_key", statusCode: 403, message: "private details" },
        headers: null,
      };
    },
  }, "retry-me"), { message: "Email request failed" });
});
