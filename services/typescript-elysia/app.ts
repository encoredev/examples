import { Database } from "@encore.dev/sdk/storage/postgres";
import { Elysia, t } from "elysia";

const db = new Database("{{ident}}", { migrations: "./migrations" });

export const app = new Elysia({ prefix: "/{{name}}" })
  .get("/shows/:id", async ({ params, status }) => {
    const show = await db.queryRow<{ remaining: number }>`
      SELECT remaining FROM shows WHERE id = ${params.id}`;
    return show ?? status(404, { error: "Unknown show" });
  })
  .post(
    "/shows/:id/claim",
    async ({ params, body, status }) => {
      // Check availability and claim the tickets in the same statement.
      const show = await db.queryRow<{ remaining: number }>`
        UPDATE shows SET remaining = remaining - ${body.quantity}
        WHERE id = ${params.id} AND remaining >= ${body.quantity}
        RETURNING remaining`;
      return show ?? status(409, { error: "Tickets unavailable" });
    },
    { body: t.Object({ quantity: t.Integer({ minimum: 1, maximum: 5 }) }) },
  );
