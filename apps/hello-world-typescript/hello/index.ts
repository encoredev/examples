// The hello service greets you by name.
//
//   GET /hello/:name  answers {"message": "Hello, <name>!"}
import { listenAddr, start } from "@encore.dev/sdk";
import log from "@encore.dev/sdk/log";
import { onShutdown } from "@encore.dev/sdk/shutdown";
import { instrument } from "@encore.dev/sdk/tracing/bun";
import type { BunRequest } from "bun";

function greet(req: BunRequest<"/hello/:name">): Response {
  return Response.json({ message: `Hello, ${req.params.name}!` });
}

// The host:port Encore assigns the service; run on its own, 0.0.0.0:$PORT
// (8080 by default). instrument() gives each request a span in Encore's traces.
const addr = listenAddr();
const at = addr.lastIndexOf(":");
const server = Bun.serve(
  instrument({
    hostname: addr.slice(0, at),
    port: Number(addr.slice(at + 1)),
    routes: {
      "/hello/:name": { GET: greet },
    },
    fetch: () => Response.json({ error: "not found" }, { status: 404 }),
  }),
);

// Starts Encore's runtime and registers its OpenTelemetry globals.
await start();

log.info("listening", { addr: `${server.hostname}:${server.port}` });

// On shutdown, finish the requests in flight before Encore flushes telemetry.
onShutdown(() => server.stop());
