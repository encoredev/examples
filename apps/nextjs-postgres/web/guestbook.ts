// Calls the guestbook service, from server-side code only: Server Components
// and Server Actions. Never import it from a "use client" module.
//
// Load it with `await import("@/guestbook")` where it is needed, not with a
// static import: loading it starts Encore's runtime, which `next build`
// (loading every route to read its config) has none of.
import { serviceClient } from "@encore.dev/sdk/clients";

const guestbook = serviceClient("guestbook");

/** One guestbook entry. */
export type Entry = {
  id: number;
  name: string;
  message: string;
  created_at: string;
};

/** Returns the newest entries, newest first. */
export async function listEntries(): Promise<Entry[]> {
  const res = await guestbook.fetch("/guestbook/entries");
  if (!res.ok) throw new Error(`guestbook: ${res.status}`);
  const { entries } = (await res.json()) as { entries: Entry[] };
  return entries;
}

/** Signs the guestbook, returning an error message if the service refuses the entry. */
export async function addEntry(name: string, message: string): Promise<string | undefined> {
  const res = await guestbook.fetch("/guestbook/entries", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name, message }),
  });
  if (res.status === 400) {
    const { error } = (await res.json()) as { error: string };
    return error;
  }
  if (!res.ok) throw new Error(`guestbook: ${res.status}`);
  return undefined;
}
