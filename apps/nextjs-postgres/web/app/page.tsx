// The guestbook page: a Server Component that gets the entries from the
// guestbook service while rendering, and a form whose Server Action adds one.
// Both run on the server, inside the web service.
import { sign } from "./actions";

// Render at request time, so each load shows the entries as they are now (and
// `next build` doesn't call the guestbook service while prerendering).
export const dynamic = "force-dynamic";

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  // Imported on first use: see "Building" in the README.
  const { listEntries } = await import("@/guestbook");
  const entries = await listEntries();

  return (
    <main>
      <h1>Guestbook</h1>

      <form action={sign}>
        <input name="name" placeholder="Your name" maxLength={80} required />
        <textarea name="message" placeholder="Say hello" maxLength={500} required />
        <button type="submit">Sign the guestbook</button>
        {error && <p className="error">{error}</p>}
      </form>

      {entries.length === 0 ? (
        <p className="empty">No entries yet. Be the first to sign.</p>
      ) : (
        <ul className="entries">
          {entries.map((e) => (
            <li key={e.id}>
              <p className="message">{e.message}</p>
              <p className="meta">
                <strong>{e.name}</strong>{" "}
                <time dateTime={e.created_at}>{e.created_at.slice(0, 16).replace("T", " ")} UTC</time>
              </p>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
