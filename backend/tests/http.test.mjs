import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { createApp } from "../dist/app.js";

test("health, CORS and owner authentication with a simulated verifier", async (t) => {
  const origin = "https://app.example";
  const server = createApp({
    origin,
    ownerId: "owner",
    production: true,
    verify: async (token) => {
      if (token === "offline") throw Error("private error");
      return token === "invalid" ? null : token;
    },
  }).listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const root = "http://127.0.0.1:" + server.address().port;
  const health = await fetch(root + "/health", { headers: { origin } });
  assert.deepEqual(await health.json(), { status: "ok" });
  assert.equal(health.headers.get("access-control-allow-origin"), origin);
  assert.equal(health.headers.get("x-content-type-options"), "nosniff");
  assert.equal(
    (
      await fetch(root + "/health", {
        headers: { origin: "https://other.example" },
      })
    ).status,
    403,
  );
  for (const [authorization, status] of [
    ["", 401],
    ["Basic owner", 401],
    ["Bearer invalid", 401],
    ["Bearer other", 403],
    ["Bearer offline", 503],
    ["Bearer owner", 200],
  ]) {
    const res = await fetch(root + "/api/session", {
      headers: { authorization },
    });
    assert.equal(res.status, status);
    assert.doesNotMatch(await res.text(), /private error|Bearer/);
  }
});
