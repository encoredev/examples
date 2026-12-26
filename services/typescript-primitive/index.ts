import { listenAddr, start } from "@encore.dev/sdk";
import { secret } from "@encore.dev/sdk/config";
import { onShutdown } from "@encore.dev/sdk/shutdown";
import { instrument } from "@encore.dev/sdk/tracing/bun";
import { estimate } from "./estimate.ts";

// A project key with only the read scope, from https://primitivesystems.dev/console/settings.
const readKey = secret("PrimitiveReadKey");

// Keep the target on the server. A caller cannot select a different job or project.
const target = {
  workspaceId: "",
  projectId: "",
  environment: "development",
  job: "report",
};

const addr = listenAddr();
const at = addr.lastIndexOf(":");
const server = Bun.serve(
  instrument({
    hostname: addr.slice(0, at),
    port: Number(addr.slice(at + 1)),
    routes: {
      "/{{name}}/estimate": { GET: () => estimate(target, readKey()) },
    },
    fetch: () => new Response("not found", { status: 404 }),
  }),
);

await start();
onShutdown(() => server.stop());
