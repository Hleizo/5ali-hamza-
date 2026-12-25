import { chromium } from "playwright";
import { strict as assert } from "node:assert";
import fs from "node:fs";
import sharp from "sharp";
const browser = await chromium.launch(),
  ctx = await browser.newContext({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
  }),
  p = await ctx.newPage();
const origin = "http://127.0.0.1:4173",
  requests = [];
ctx.on("request", (r) => {
  if (/^https?:/.test(r.url()) && !r.url().startsWith(origin))
    requests.push(r.url());
});
p.on("pageerror", (e) => console.error(e.message));
p.on("console", (m) => {
  if (m.type() === "error") console.error(m.text().slice(0, 200));
});
p.on("dialog", (d) => d.accept());
p.setDefaultTimeout(9000);
const tap = (s) =>
  p.getByRole("button", { name: s, exact: true }).first().tap();
const field = (s) => p.locator('[name="' + s + '"]');
const text = (s) => p.getByText(s, { exact: true }).first().waitFor();
const shot = (name) => p.screenshot({ path: "test-results/" + name + ".png" });
fs.mkdirSync("test-results", { recursive: true });
try {
  await p.goto(origin + "/?demo");
  await text("960.000");
  await p.waitForFunction(
    () => navigator.serviceWorker.controller != null,
    null,
    { timeout: 18000 },
  );
  console.log(
    "Precached",
    await p.evaluate(
      async () =>
        [...(await (await caches.open((await caches.keys())[0])).keys())]
          .length,
    ),
  );
  await ctx.setOffline(true);
  await p.reload();
  await text("960.000");
  await tap("المزيد");
  await tap("اسأل دفتري");
  await tap("إذا دفعت كل اللي عليّ لنهاية الشهر كم بضل معي؟");
  await text("760.000");
  await tap("المزيد");
  await tap("الإدارة");
  await tap("مراجعة الحركات");
  await p.locator(".row").filter({ hasText: "أجرة نقل" }).last().tap();
  await tap("تصحيح الحركة");
  await field("المبلغ").fill("25");
  await field("سبب التصحيح").fill("تصحيح سند النقل");
  await tap("مراجعة مصروف");
  await tap("تأكيد التصحيح");
  await tap("الرئيسية");
  await text("955.000");
  await tap("الحسابات");
  await tap("التقارير");
  await text("85.000");
  for (const label of ["تنزيل PDF", "تنزيل Excel"]) {
    const pending = p.waitForEvent("download");
    await tap(label);
    const f = await pending;
    await f.saveAs("test-results/" + f.suggestedFilename());
  }
  await tap("يومي");
  await text("التقويم");
  await tap("إضافة");
  await tap("تصوير فاتورة");
  const upload = p.locator("input[type=file]").last();
  const sample = {
    name: "invoice.png",
    mimeType: "image/png",
    buffer: await sharp(
      Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="350"><rect width="800" height="350" fill="white"/><g font-size="42" fill="#101010"><text x="40" y="80">Invoice #INV-202</text><text x="40" y="150">Boxes 3 x 12</text><text x="40" y="230">Total 36.000</text></g></svg>',
      ),
    )
      .png()
      .toBuffer(),
  };
  await upload.setInputFiles(sample);
  await p.waitForFunction(
    () =>
      document
        .querySelector("main details:last-of-type p")
        ?.textContent?.includes("36"),
    null,
    { timeout: 45000 },
  );
  await shot("ocr");
  await upload.setInputFiles(sample);
  await text("الملف مكرر");
  await p.reload();
  await text("955.000");
  await tap("المزيد");
  await tap("الإدارة");
  await tap("النسخ الاحتياطي والاستعادة");
  const pending = p.waitForEvent("download");
  await tap("تنزيل نسخة احتياطية");
  await (await pending).saveAs("test-results/backup.json");
  const data = JSON.parse(fs.readFileSync("test-results/backup.json"));
  assert.equal(data.book.files.length, 1);
  const second = await browser.newContext({ hasTouch: true }),
    other = await second.newPage();
  other.setDefaultTimeout(8000);
  other.on("dialog", (d) => d.accept());
  await other.goto(origin + "/admin/?demo");
  await other.getByText("النسخ الاحتياطي والاستعادة").tap();
  await other
    .locator("input[type=file]")
    .setInputFiles("test-results/backup.json");
  await other.getByText("تأكيد الاستعادة").tap();
  await other.locator(".balance").getByText("955.000").waitFor();
  await other.reload();
  await other.getByText("955.000").first().waitFor();
  await other.getByText("المزيد").tap();
  await other.getByText("الشركات والمستندات").tap();
  await other.getByText("المرفقات").tap();
  await other.getByText("invoice.png").waitFor();
  await second.close();
  await p.goto(origin + "/manager/?demo");
  await text("التقويم");
  await p.goto(origin + "/admin/?demo");
  await text("مراجعة الحركات");
  await tap("إضافة");
  await tap("مصروف");
  await field("المبلغ").fill("0.125");
  await tap("نقل");
  await tap("مراجعة مصروف");
  await p.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...a) {
      IDBObjectStore.prototype.put = put;
      throw new DOMException("full", "QuotaExceededError");
    };
  });
  await tap("تأكيد وحفظ");
  await text("إعادة المحاولة");
  await shot("failed-write");
  await tap("إعادة المحاولة");
  await text("954.875");
  await p.reload();
  await text("954.875");
  assert.deepEqual(requests, []);
  console.log("offline and backup OK");
} catch (err) {
  await shot("offline-failed");
  console.log((await p.locator("body").innerText()).slice(0, 900));
  throw err;
} finally {
  await browser.close();
}
