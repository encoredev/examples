// An uptime monitor: it keeps a list of websites, checks whether each is up,
// and posts to Slack when one goes down or comes back up.
//
//   GET    /{{name}}/sites            list the monitored sites
//   POST   /{{name}}/sites            monitor a site, from {"url": "..."}
//   GET    /{{name}}/sites/:id        get one site
//   DELETE /{{name}}/sites/:id        stop monitoring a site
//   POST   /{{name}}/sites/:id/check  check one site now
//   POST   /{{name}}/check-all        check every site (the cron job runs this hourly)
//   GET    /{{name}}/status           each site's most recent check
//   GET    /{{name}}/ping/:url        check any URL once, without recording it
import { listenAddr, start } from "@encore.dev/sdk";
import log from "@encore.dev/sdk/log";
import { onShutdown } from "@encore.dev/sdk/shutdown";
import { instrument } from "@encore.dev/sdk/tracing/bun";
import { checkAll, checkSite, pingUrl, status } from "./check";
import { error } from "./http";
import { addSite, deleteSite, getSite, listSites } from "./sites";
// Declares the subscription that notifies Slack, which start() below starts.
import "./slack";

// The host:port Encore assigns the service; run on its own, 0.0.0.0:$PORT
// (8080 by default). instrument() gives each request a span in Encore's traces.
const addr = listenAddr();
const at = addr.lastIndexOf(":");
const server = Bun.serve(
  instrument({
    hostname: addr.slice(0, at),
    port: Number(addr.slice(at + 1)),
    routes: {
      "/{{name}}/sites": { GET: listSites, POST: addSite },
      "/{{name}}/sites/:id": { GET: getSite, DELETE: deleteSite },
      "/{{name}}/sites/:id/check": { POST: checkSite },
      // The cron job's path: checkAllJob in check.ts.
      "/{{name}}/check-all": { POST: checkAll },
      "/{{name}}/status": { GET: status },
      "/{{name}}/ping/:url": { GET: pingUrl },
    },
    fetch: () => error("not found", 404),
    error: (err) => {
      log.error(err, "request failed");
      return error("internal error", 500);
    },
  }),
);

// Starts Encore's runtime, registers its OpenTelemetry globals and starts the
// Slack subscription in slack.ts: until then, it receives no messages.
await start();

log.info("listening", { addr: `${server.hostname}:${server.port}` });

// On shutdown, finish the requests in flight before Encore flushes telemetry.
onShutdown(() => server.stop());
