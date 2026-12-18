import { expect, test } from "bun:test";
import { app } from "./app.ts";

const show = "http://localhost/{{name}}/shows/matinee";

function claim(quantity: number) {
  return app.handle(
    new Request(`${show}/claim`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ quantity }),
    }),
  );
}

test("two buyers cannot both claim the last five tickets", async () => {
  const responses = await Promise.all([claim(5), claim(5)]);
  expect(responses.map((response) => response.status).sort()).toEqual([200, 409]);

  const result = await app.handle(new Request(show));
  expect(await result.json()).toEqual({ remaining: 0 });
});

test("invalid quantities leave availability unchanged", async () => {
  expect((await claim(-1)).status).toBe(422);
  expect((await claim(1.5)).status).toBe(422);
  const result = await app.handle(new Request(show));
  expect(await result.json()).toEqual({ remaining: 5 });
});
