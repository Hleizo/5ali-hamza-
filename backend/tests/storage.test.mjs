import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

test("Supabase SDK adapter scopes private object requests to the current owner", async (t) => {
  const owner = randomUUID();
  Object.assign(process.env, {
    NODE_ENV: "test",
    SUPABASE_URL: "https://fixture.supabase.co",
    SUPABASE_PUBLISHABLE_KEY: "sb_publishable_fixture",
    FRONTEND_URL: "https://ui.invalid",
    PORT: "3001",
    OWNER_USER_ID: owner,
  });
  const key = "a".repeat(64),
    type = "image/png",
    file = Buffer.from("89504e470d0a1a0a", "hex");
  let legacy = false,
    requests = 0;
  t.mock.method(globalThis, "fetch", async (input, init) => {
    const req = new Request(input, init);
    assert.equal(new URL(req.url).hostname, "fixture.supabase.co");
    assert.equal(req.headers.get("authorization"), "Bearer synthetic-user");
    assert(
      new URL(req.url).pathname.endsWith(
        "/daftari-private/" + owner + "/" + key,
      ),
    );
    requests++;
    if (req.method === "POST") return Response.json({ Key: key });
    if (req.url.includes("object/info/"))
      return Response.json(
        legacy
          ? { metadata: { size: file.length, mimetype: type } }
          : { size: file.length, content_type: type },
      );
    return new Response(file, { headers: { "Content-Type": type } });
  });
  const { database } = await import("../dist/repositories/database.js");
  const repo = database("synthetic-user", owner);
  await repo.upload(key, file, type);
  assert.equal(await repo.size(key, type), file.length);
  legacy = true;
  assert.equal(await repo.size(key, type), file.length);
  await assert.rejects(repo.size(key, "application/pdf"));
  assert.deepEqual(
    Buffer.from(await (await repo.download(key)).arrayBuffer()),
    file,
  );
  assert.equal(requests, 5);
});
