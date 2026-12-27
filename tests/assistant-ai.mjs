import { signIn } from "./browser-api.mjs";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { chromium } from "playwright";

const browser = await chromium.launch();
const page = await browser.newPage({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
});
const server = await signIn(page, "http://127.0.0.1:4173");
const requests = [];
const demoRequests = [];
const draftKey = randomUUID();
const draftTarget = {
  page: "detail",
  id: randomUUID(),
  label: "فاتورة بيع",
};
let asks = 0;

try {
  await page.route(
    /\/api\/assistant\/(?:demo\/(?:status|ask)|(?:status|ask|decision))$/,
    async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path.endsWith("/status")) {
        await route.fulfill({ json: { enabled: true } });
        return;
      }
      if (path === "/api/assistant/demo/ask") {
        demoRequests.push({
          path,
          body: route.request().postDataJSON(),
        });
        await route.fulfill({
          json: {
            parts: [{ text: "إجابة عن بيانات العينة", links: [] }],
          },
        });
        return;
      }
      if (path.endsWith("/ask")) {
        const body = route.request().postDataJSON();
        requests.push({ path, body });
        asks += 1;
        await route.fulfill({
          json: {
            parts:
              asks === 1
                ? [{ text: "وصل جواب الذكاء الاصطناعي", links: [] }]
                : [
                    {
                      text: "مسودة جاهزة",
                      links: [],
                      draft: {
                        key: draftKey,
                        state: "pending",
                        target: draftTarget,
                      },
                    },
                  ],
          },
        });
        return;
      }
      const body = route.request().postDataJSON();
      requests.push({ path, body });
      await route.fulfill({
        json: {
          parts: [
            {
              text: "مسودة جاهزة",
              links: [],
              draft: {
                key: draftKey,
                state: body.action,
                target: draftTarget,
              },
            },
          ],
        },
      });
    },
  );

  await page.locator('[name="اسم المالك"]').fill("مالك الاختبار");
  await page.locator('[name="اسم المنشأة"]').fill("شركة الاختبار");
  await page.locator('[name="اسم المستودع"]').fill("المستودع الرئيسي");
  await page.locator('[name="النشاط"]').fill("تجارة");
  await page.getByRole("button", { name: "فتح الدفتر", exact: true }).click();
  await page.getByRole("button", { name: "اسأل دفتري", exact: true }).click();
  const input = page.locator('[name="سؤال للمساعد"]');
  await input.fill("ماذا تستطيع أن تفعل؟");
  await page.getByRole("button", { name: "إرسال السؤال", exact: true }).click();
  await page.getByText("وصل جواب الذكاء الاصطناعي", { exact: true }).waitFor();
  await input.fill("جهز مسودة بيع");
  await page.getByRole("button", { name: "إرسال السؤال", exact: true }).click();
  await page.getByText("مسودة جاهزة", { exact: true }).waitFor();
  await page
    .getByRole("button", { name: "تأكيد المسودة", exact: true })
    .click();
  await page.getByText("تم تأكيد المسودة.", { exact: true }).waitFor();

  assert.equal(asks, 2);
  assert.equal(requests[0].path, "/api/assistant/ask");
  assert.equal(requests[0].body.question, "ماذا تستطيع أن تفعل؟");
  assert.ok(requests[0].body.thread);
  assert.ok(requests[0].body.scope);
  assert.equal(requests[2].path, "/api/assistant/decision");
  assert.equal(requests[2].body.action, "confirm");

  await page.goto("http://127.0.0.1:4173/?demo");
  await page.getByRole("button", { name: "اسأل دفتري", exact: true }).click();
  await page.locator('[name="سؤال للمساعد"]').fill("كم رصيد العينة؟");
  await page.getByRole("button", { name: "إرسال السؤال", exact: true }).click();
  await page.getByText("إجابة عن بيانات العينة", { exact: true }).waitFor();
  assert.deepEqual(demoRequests, [
    {
      path: "/api/assistant/demo/ask",
      body: { question: "كم رصيد العينة؟" },
    },
  ]);
  console.log("owner AI drafts and public synthetic demo AI passed");
} finally {
  await browser.close();
  await server.close();
}
