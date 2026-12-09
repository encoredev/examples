// The guestbook service stores the guestbook's entries.
//
//   GET  /guestbook/entries  the newest entries, newest first
//   POST /guestbook/entries  add one, from {"name": "...", "message": "..."}
import { listenAddr, start } from "@encore.dev/sdk";
import log from "@encore.dev/sdk/log";
import { onShutdown } from "@encore.dev/sdk/shutdown";
import { Database } from "@encore.dev/sdk/storage/postgres";
import { instrument } from "@encore.dev/sdk/tracing/bun";

// Encore provisions the database and applies ./migrations before the service starts.
const db = new Database("guestbook", { migrations: "./migrations" });

/** One guestbook entry. */
type Entry = {
  id: number;
  name: string;
  message: string;
  created_at: string;
};

// The limits on a name's and a message's length, in characters.
const maxName = 80;
const maxMessage = 500;

type Row = { id: number; name: string; message: string; created_at: Date };

function toEntry(r: Row): Entry {
  return { id: r.id, name: r.name, message: r.message, created_at: r.created_at.toISOString() };
}

async function listEntries(): Promise<Response> {
  const rows = await db.queryAll<Row>`
    SELECT id, name, message, created_at FROM entry
    ORDER BY id DESC
    LIMIT 50
  `;
  return json({ entries: rows.map(toEntry) });
}

async function addEntry(req: Request): Promise<Response> {
  const body = (await req.json().catch(() => undefined)) as
    | { name?: unknown; message?: unknown }
    | null
    | undefined;
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const message = typeof body?.message === "string" ? body.message.trim() : "";
  if (name === "" || message === "") {
    return error("Both a name and a message are needed.", 400);
  }
  if (name.length > maxName) {
    return error(`The name can be at most ${maxName} characters.`, 400);
  }
  if (message.length > maxMessage) {
    return error(`The message can be at most ${maxMessage} characters.`, 400);
  }

  const row = await db.queryRow<Row>`
    INSERT INTO entry (name, message)
    VALUES (${name}, ${message})
    RETURNING id, name, message, created_at
  `;
  log.info("signed the guestbook", { name });
  return json(toEntry(row!), 201);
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
      "/guestbook/entries": { GET: listEntries, POST: addEntry },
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
