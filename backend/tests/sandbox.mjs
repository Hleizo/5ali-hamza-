import { PGlite } from "@electric-sql/pglite";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { installFixture } from "./fixture.mjs";
import { createApp } from "../dist/app.js";
import { business } from "../dist/routes/business.js";
import { authentication } from "../dist/controllers/auth.js";

export async function sandbox(origin,provider) {
  const sql = new PGlite();
  const ownerId = randomUUID(),
    other = randomUUID(),
    files = new Map();
  await installFixture((s) => sql.exec(s));
  await sql.exec(
    `insert into auth.users values ('${ownerId}'); insert into daftari_private.owner_registry(owner_id) values ('${ownerId}');set role authenticated;set request.jwt.claim.sub='${ownerId}';`,
  );
  async function rpc(s, args) {
    try {
      return (await sql.query(s, args)).rows[0].value;
    } catch (err) {
      console.error("Fixture", err.message);
      throw err;
    }
  }
  const repo = {
    chat:(op,payload)=>rpc("select public.assistant_history($1,$2) as value",[op,payload]),
    read: (rev) => rpc("select public.read_book($1) as value", [rev]),
    commit: (rev, key, data) =>
      rpc("select public.commit_book($1,$2,$3) as value", [rev, key, data]),
    upload: async (hash, b, type) => files.set(hash, new Blob([b], { type })),
    download: async (hash) => files.get(hash),
    size: async (hash) => files.get(hash).size,
  };
  const config = {
    origin,
    ownerId,
    production: false,
    url: "https://fixture.invalid",
    key: "mock",
  };
  const auth = authentication(config, async (url, init) => {
    if (url.includes("logout")) return new Response(null, { status: 204 });
    const { email, password, refresh_token } = JSON.parse(init.body);
    if (password !== "fixture" && refresh_token !== "test-refresh")
      return new Response(null, { status: 400 });
    return Response.json({
      access_token: "test-access",
      refresh_token: "test-refresh",
      expires_in: 3600,
      user: { id: email === "other@example.org" ? other : ownerId },
    });
  });
  const app = createApp({
    ...config,
    auth,
    verify: async (token) => (token === "test-access" ? ownerId : null),
    business: business(() => repo,provider),
  });
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  return {
    sql,repo,ownerId,other,
    url: "http://127.0.0.1:" + server.address().port,
    async close() {
      server.close();
      await sql.close();
    },
  };
}
