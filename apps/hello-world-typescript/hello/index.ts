// The hello service greets you by name.
//
//   GET /hello/:name  answers {"message": "Hello, <name>!"}
import log from "@encore.dev/sdk/log";
import { onShutdown } from "@encore.dev/sdk/shutdown";
import type { BunRequest } from "bun";

function greet(req: BunRequest<"/hello/:name">): Response {
  return Response.json({ message: `Hello, ${req.params.name}!` });
}

// Encore's local run supplies ENCORE_LISTEN_ADDR as host:port. Run on its own,
// this falls back to PORT and then to 8080.
function listenAddr(): { hostname?: string; port: number } {
  const addr = process.env.ENCORE_LISTEN_ADDR;
  if (addr) {
    const at = addr.lastIndexOf(":");
    return { hostname: addr.slice(0, at) || undefined, port: Number(addr.slice(at + 1)) };
  }
  return { port: Number(process.env.PORT ?? 8080) };
}

const server = Bun.serve({
  ...listenAddr(),
  routes: {
    "/hello/:name": { GET: greet },
  },
  fetch: () => Response.json({ error: "not found" }, { status: 404 }),
});

log.info("listening", { addr: `${server.hostname}:${server.port}` });

// On shutdown, finish the requests in flight before Encore flushes telemetry.
onShutdown(() => server.stop());
