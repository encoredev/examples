import type { Resend } from "resend";

type Mailer = Pick<Resend["emails"], "send">;

// Keep the recipient and content fixed. Only the background job supplies a request ID.
export async function sendTestEmail(mailer: Mailer, requestId?: string) {
  const { data, error } = await mailer.send(
    {
      from: "Acme <onboarding@resend.dev>",
      to: ["delivered@resend.dev"],
      subject: "Hello from TypeScript",
      html: "<strong>Your first email from Encore and Resend.</strong>",
    },
    requestId ? { idempotencyKey: `email/${requestId}` } : undefined,
  );
  if (error || !data?.id) throw new Error("Email request failed");
  return data.id;
}
