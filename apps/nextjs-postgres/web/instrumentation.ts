// Next.js calls register() once, as its server starts. On the Node.js runtime it
// starts Encore's runtime, which registers Encore's OpenTelemetry globals: Next's
// spans then join the trace of the request that reached the service, and are
// recorded in Encore's traces. (`next build` doesn't call it.)
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  // Imported here, on the Node.js runtime only: the SDK loads a native library.
  const { start } = await import("@encore.dev/sdk");
  await start();
}
