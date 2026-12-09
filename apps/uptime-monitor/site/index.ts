// The site service keeps the list of websites to monitor.
//
//   GET    /site/sites      list the sites
//   POST   /site/sites      add a site, from {"url": "..."}
//   GET    /site/sites/:id  get one site
//   DELETE /site/sites/:id  stop monitoring a site
import { listenAddr, start } from "@encore.dev/sdk";
import log from "@encore.dev/sdk/log";
import { onShutdown } from "@encore.dev/sdk/shutdown";
import { Database } from "@encore.dev/sdk/storage/postgres";
import { instrument } from "@encore.dev/sdk/tracing/bun";
import type { BunRequest } from "bun";

// Encore provisions the database and applies ./migrations before the service starts.
const db = new Database("site", { migrations: "./migrations" });

/** A monitored website. */
type Site = {
  id: number;
  /** The site's address, a full http or https URL. */
  url: string;
};

// At most this many sites can be monitored, to limit abuse.
const maxSites = 20;

async function listSites(): Promise<Response> {
  const sites = await db.queryAll<Site>`SELECT id, url FROM sites ORDER BY id`;
  return json({ sites });
}

async function addSite(req: Request): Promise<Response> {
  const body = (await req.json().catch(() => undefined)) as { url?: unknown } | null | undefined;
  if (typeof body?.url !== "string" || body.url.trim() === "") {
    return error('the body must be JSON like {"url": "example.com"}', 400);
  }
  const url = normalizeURL(body.url.trim());
  if (url === undefined) {
    return error("the url must be an http or https address, such as example.com", 400);
  }

  const count = await db.queryRow<{ n: number }>`SELECT count(*)::int AS n FROM sites`;
  if ((count?.n ?? 0) >= maxSites) {
    return error(`too many sites: at most ${maxSites} can be monitored`, 429);
  }

  const site = await db.queryRow<Site>`
    INSERT INTO sites (url) VALUES (${url})
    ON CONFLICT (url) DO NOTHING
    RETURNING id, url
  `;
  if (!site) {
    return error("the site is already being monitored", 409);
  }
  log.info("added site", { site: site.url });
  return json(site, 201);
}

async function getSite(req: BunRequest<"/site/sites/:id">): Promise<Response> {
  const id = siteId(req);
  if (id === undefined) {
    return error("the site id must be a number", 400);
  }
  const site = await db.queryRow<Site>`SELECT id, url FROM sites WHERE id = ${id}`;
  return site ? json(site) : error("no such site", 404);
}

async function deleteSite(req: BunRequest<"/site/sites/:id">): Promise<Response> {
  const id = siteId(req);
  if (id === undefined) {
    return error("the site id must be a number", 400);
  }
  const { rowsAffected } = await db.exec`DELETE FROM sites WHERE id = ${id}`;
  if (rowsAffected === 0n) {
    return error("no such site", 404);
  }
  return new Response(null, { status: 204 });
}

// Returns raw as a full http(s) URL, assuming https without a scheme, or
// undefined if it isn't one. Parsing percent-encodes characters such as < and
// >, so the URL is safe to show in Slack's markup.
function normalizeURL(raw: string): string | undefined {
  if (raw.length > 2048) return undefined;
  const hasScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw);
  let url: URL;
  try {
    url = new URL(hasScheme ? raw : `https://${raw}`);
  } catch {
    return undefined;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return undefined;
  if (url.hostname === "" || url.username !== "" || url.password !== "") return undefined;
  return url.href;
}

function siteId(req: BunRequest<"/site/sites/:id">): number | undefined {
  const id = Number(req.params.id);
  return Number.isSafeInteger(id) && id > 0 ? id : undefined;
}

function json(body: unknown, status = 200): Response {
  return Response.json(body, { status });
}

function error(message: string, status: number): Response {
  return json({ error: message }, status);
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
      "/site/sites": { GET: listSites, POST: addSite },
      "/site/sites/:id": { GET: getSite, DELETE: deleteSite },
    },
    fetch: () => error("not found", 404),
    error: (err) => {
      log.error(err, "request failed");
      return error("internal error", 500);
    },
  }),
);

// Starts Encore's runtime and registers its OpenTelemetry globals.
await start();

log.info("listening", { addr: `${server.hostname}:${server.port}` });

// On shutdown, finish the requests in flight before Encore flushes telemetry.
onShutdown(() => server.stop());
