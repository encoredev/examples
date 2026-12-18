import { Subscription, Topic } from "@encore.dev/sdk/pubsub";
import { Bucket } from "@encore.dev/sdk/storage/objects";
import { Database } from "@encore.dev/sdk/storage/postgres";

// Encore resolves migrations relative to this file and packages the SQL separately from the JS bundle.
export const db = new Database("{{ident}}", { migrations: "./migrations" });
export const notes = new Bucket("{{kebab}}-notes");
export const uploaded = new Topic<{ digest: string }>("{{kebab}}-uploaded", {
  deliveryGuarantee: "at-least-once",
});

export const countWords = new Subscription(uploaded, "{{kebab}}-count-words", {
  handler: async ({ data: { digest } }) => {
    const file = await notes.download(digest);
    const text = (await file.bytes()).toString("utf8");
    const words = text.match(/\S+/g)?.length ?? 0;
    // Identical files and repeated deliveries share one result.
    await db.exec`
      INSERT INTO note_counts (digest, words) VALUES (${digest}, ${words})
      ON CONFLICT (digest) DO NOTHING`;
  },
});
