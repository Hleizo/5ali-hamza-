import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
import { PDFDocument, StandardFonts } from "pdf-lib";
fs.mkdirSync("test-results", { recursive: true });
const browser = await chromium.launch();
const ctx = await browser.newContext({
  isMobile: true,
  hasTouch: true,
  viewport: { width: 360, height: 790 },
});
const page = await ctx.newPage();
page.setDefaultTimeout(9000);
const tap = (text) =>
  page.getByRole("button", { name: text, exact: true }).first().tap();
const see = (text) => page.getByText(text, { exact: true }).first().waitFor();
const field = (label) => page.locator('[name="' + label + '"]').first();
page.on("dialog", (d) => d.accept());
page.on("pageerror", (err) => console.log(err.message));
try {
  const session = await ctx.newCDPSession(page);
  await session.send("Network.enable");
  await session.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: 140,
    downloadThroughput: 4000000,
    uploadThroughput: 500000,
  });
  await page.goto("http://127.0.0.1:4173/?demo");
  await page.waitForFunction(
    () => navigator.serviceWorker.controller != null,
    null,
    { timeout: 30000 },
  );
  await ctx.setOffline(true);
  await tap("إضافة");
  await tap("تصوير فاتورة");
  const pdf = await PDFDocument.create(),
    font = await pdf.embedFont(StandardFonts.Helvetica);
  pdf
    .addPage()
    .drawText("Invoice #TX-444\n2022-01-01\nProduct 4 x 10\nTotal 40.000", {
      font,
      x: 45,
      y: 700,
      size: 18,
    });
  const buffer = Buffer.from(await pdf.save());
  const file = { name: "invoice.pdf", mimeType: "application/pdf", buffer };
  await page.locator("input[type=file]").last().setInputFiles(file);
  await see("TX-444");
  await see("40.000");
  await page.locator("input[type=file]").last().setInputFiles(file);
  await see("الملف مكرر");
  await tap("فتح المسودة للمراجعة");
  await tap("حفظ مسودة");
  await tap("الرئيسية");
  await see("960.000");
  await see("120.000");
  await see("200.000");
  await tap("المزيد");
  await tap("الشركات والمستندات");
  await tap("مركز المستندات");
  await tap("ورقة مواصفات");
  await field("إعداد لصالح").selectOption("c");
  await field("اللغة").selectOption("English");
  await field("المنتج أو الخدمة").fill("Packaging");
  await field("المواصفة").fill("Width");
  await field("القيمة").fill("25");
  await field("الوحدة").fill("cm");
  await tap("معاينة المستند");
  await tap("حفظ نسخة");
  await see("معاينة المستند");
  await tap("تكرار");
  await page.waitForTimeout(300);
  const dl = page.waitForEvent("download");
  await tap("تنزيل PDF");
  await (await dl).saveAs("test-results/datasheet.pdf");
  await tap("يومي");
  await tap("+ مهمة");
  await field("العنوان").fill("متابعة موعد");
  await tap("حفظ الموعد");
  await page.getByText("متابعة موعد", { exact: false }).last().tap();
  await tap("إتمام");
  await tap("الرئيسية");
  await see("960.000");
  await tap("إضافة");
  await tap("مصروف");
  await field("المبلغ").fill("10");
  await tap("نقل");
  await tap("مراجعة مصروف");
  await page.getByRole("button", { name: "تأكيد وحفظ" }).evaluate((el) => {
    el.click();
    el.click();
  });
  await tap("الرئيسية");
  await see("950.000");
  assert.equal(
    await page.locator("button.row").filter({ hasText: "10.000" }).count(),
    1,
  );
  console.log(
    "offline embedded PDF, duplicate, draft, saved English sheet, planning and repeat submission passed",
  );
} catch (e) {
  console.log((await page.locator("body").innerText()).slice(0, 800));
  throw e;
} finally {
  await browser.close();
}
