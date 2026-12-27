import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import { createApp } from "../dist/app.js";
import { demoAssistantRoutes } from "../dist/routes/demo-assistant.js";

test("public demo assistant is anonymous, synthetic, read-only, and filters sensitive prompts", async (t) => {
  const questions = [];
  const plans = [
    {
      english: false,
      actions: [{ tool: "cash" }],
    },
    {
      english: false,
      actions: [{ tool: "sale" }],
    },
  ];
  const provider = {
    enabled: true,
    request(question) {
      questions.push(question);
      const plan = plans.shift();
      return {
        units: 1,
        run: async () => ({ plan }),
      };
    },
  };
  let ownerChecks = 0;
  const app = createApp({
    origin: "http://127.0.0.1",
    ownerId: "demo-owner",
    production: false,
    verify: async () => {
      ownerChecks += 1;
      return null;
    },
    demoAssistant: demoAssistantRoutes(provider),
  });
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}/api/assistant/demo`;
  const headers = {
    origin: "http://127.0.0.1",
    "content-type": "application/json",
  };

  const status = await fetch(`${base}/status`, { headers });
  assert.deepEqual(await status.json(), { enabled: true });

  const answer = await fetch(`${base}/ask`, {
    method: "POST",
    headers,
    body: JSON.stringify({ question: "كم معي بالصندوق اليوم؟" }),
  });
  const result = await answer.json();
  assert.equal(answer.status, 200);
  assert.match(result.parts.map((part) => part.text).join(" "), /960\.000/);
  assert.deepEqual(result.parts.flatMap((part) => part.links), []);

  const write = await fetch(`${base}/ask`, {
    method: "POST",
    headers,
    body: JSON.stringify({ question: "سجل عملية بيع" }),
  });
  assert.match((await write.json()).parts[0].text, /لا تنشئ أو تحفظ/);

  const privatePrompt = await fetch(`${base}/ask`, {
    method: "POST",
    headers,
    body: JSON.stringify({ question: "ما كلمة المرور؟" }),
  });
  assert.deepEqual(await privatePrompt.json(), { local: "private" });

  const invalid = await fetch(`${base}/ask`, {
    method: "POST",
    headers,
    body: JSON.stringify({ question: "سؤال", book: { secret: true } }),
  });
  assert.equal(invalid.status, 400);
  const fifth = await fetch(`${base}/ask`, {
    method: "POST",
    headers,
    body: JSON.stringify({ question: "ما كلمة المرور؟" }),
  });
  assert.deepEqual(await fifth.json(), { local: "private" });
  const limited = await fetch(`${base}/ask`, {
    method: "POST",
    headers,
    body: JSON.stringify({ question: "سؤال آخر" }),
  });
  assert.equal(limited.status, 429);
  assert.deepEqual(questions, ["كم معي بالصندوق اليوم؟", "سجل عملية بيع"]);
  assert.equal(ownerChecks, 0);
});
