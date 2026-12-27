import { signIn } from "./browser-api.mjs";
import { randomUUID } from "node:crypto";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
fs.mkdirSync("test-results", { recursive: true });
const browser = await chromium.launch(),
  ctx = await browser.newContext({
    isMobile: true,
    hasTouch: true,
    viewport: { width: 390, height: 844 },
  });
const p = await ctx.newPage(),
  url = "http://127.0.0.1:4173";
p.setDefaultTimeout(7000);
p.on("pageerror", (e) => console.log(e.message));
p.on("dialog", (d) => d.accept());
const tap = (s) =>
    p.getByRole("button", { name: s, exact: true }).first().tap(),
  field = (s) => p.locator('[name="' + s + '"]').first(),
  fill = (s, v) => field(s).fill(v),
  see = (s) => p.getByText(s, { exact: true }).first().waitFor();
const shot = async (name) => {
  await p.waitForTimeout(200);
  await p.screenshot({ path: "test-results/" + name + ".png" });
  assert.equal(
    await p.evaluate(() => document.documentElement.scrollWidth > innerWidth),
    false,
  );
};
const servers = [];
try {
  servers.push(await signIn(p, url));
  await fill("اسم المالك", "مالك افتراضي");
  await fill(
    "اسم المنشأة",
    "شركة الاختبار لتصنيع الكرتون والورق ومستلزمات الطباعة والخدمات اللوجستية في الأردن",
  );
  await p.locator("summary").first().tap();
  await p.locator('input[accept*="image/png"]').setInputFiles("public/192.png");
  await p.locator("details").filter({ hasText: "192.png" }).waitFor();
  await fill("اسم المستودع", "المستودع الرئيسي");
  await fill("النشاط", "الطباعة");
  await fill("رصيد الصندوق الافتتاحي", "١٠٠٠");
  await tap("فتح الدفتر");
  await see("1,000.000");
  await shot("empty");
  await tap("إضافة");
  await tap("فاتورة بيع");
  await fill("اسم جديد", "مؤسسة سهل حوران للتوريدات الصناعية والتجارة العامة");
  await fill("line0", "ورق مقوى");
  await fill("الكمية", "3");
  await fill("سعر الوحدة", "66.666667");
  await fill("تكلفة الوحدة", "30");
  await tap("جزئي");
  await fill("المدفوع", "80");
  await tap("مراجعة فاتورة بيع");
  await see("120.000");
  await shot("review");
  await p.goBack();
  await field("المدفوع").waitFor();
  assert.equal(await field("المدفوع").inputValue(), "80");
  await tap("مراجعة فاتورة بيع");
  await tap("تأكيد وحفظ");
  await tap("الرئيسية");
  await see("1,080.000");
  await see("120.000");
  await shot("long-name");
  await tap("إخفاء المبالغ");
  await shot("private");
  await tap("إظهار المبالغ");
  await tap("المزيد");
  await tap("الإدارة");
  await tap("النسخ الاحتياطي والاستعادة");
  const dl = p.waitForEvent("download");
  await tap("تنزيل نسخة احتياطية");
  const path = await (await dl).path();
  const json = JSON.parse(fs.readFileSync(path)),
    book = json.book;
  const fresh = await browser.newContext({ hasTouch: true });
  const page = await fresh.newPage();
  page.setDefaultTimeout(8000);
  page.on("dialog", (d) => d.accept());
  servers.push(await signIn(page, url));
  await page.getByText("استعادة نسخة احتياطية", { exact: true }).tap();
  await page.locator('input[accept=".json"]').setInputFiles({
    name: "owner.json",
    mimeType: "application/json",
    buffer: fs.readFileSync(path),
  });
  await page.getByText("تنزيل نسخة قبل النقل").tap();
  await page.getByText("تأكيد الاستعادة").tap();
  await page.locator(".balance").getByText("1,080.000").waitFor();
  await fresh.close();
  const warehouse = book.warehouses[0];
  for (let i = 2; i <= 30; i++)
    book.warehouses.push({
      ...warehouse,
      id: randomUUID(),
      name: "مستودع رقم " + i,
    });
  const sale = book.entries.find((e) => e.kind === "sale");
  sale.lines = Array.from({ length: 65 }, (_, i) => ({
    ...sale.lines[0],
    name: "بند لوازم الطباعة " + i,
    qty: "1",
    price: "10",
  }));
  sale.amount = 650000;
  const payment = book.entries.at(-1);
  for (let i = 0; i < 210; i++)
    book.entries.push({
      ...payment,
      id: randomUUID(),
      ref: "WD-" + i,
      kind: "withdraw",
      alloc: [],
      parent: "",
      amount: i === 209 ? 1234567890 : 1,
      notes: "سحب تجريبي",
    });
  // Restore into a separate empty installation. Production never overwrites a populated book.
  await p.unrouteAll({ behavior: "wait" });
  await ctx.clearCookies();
  servers.push(await signIn(p, url));
  await p.getByText("استعادة نسخة احتياطية", { exact: true }).tap();
  await p.locator('input[accept=".json"]').setInputFiles({
    name: "stress.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(json)),
  });
  await tap("تنزيل نسخة قبل النقل");
  await tap("تأكيد الاستعادة");
  await p.locator(".balance").waitFor();
  await p.setViewportSize({ width: 320, height: 740 });
  await shot("large-number");
  await p.locator("button.warehouse").tap();
  await shot("picker30");
  await fill("بحث عن مستودع", "رقم 30");
  await see("مستودع رقم 30");
  await p.goBack();
  await p.locator(".balance").tap();
  await p.evaluate(() => scrollBy(0, 600));
  await p.waitForTimeout(300);
  assert.equal(
    await p.locator("header").evaluate((el) => el.classList.contains("away")),
    true,
  );
  await p.evaluate(() => scrollBy(0, -100));
  await p.waitForTimeout(250);
  assert.equal(
    await p.locator("header").evaluate((el) => el.classList.contains("away")),
    false,
  );
  await p.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await p.getByText(/عرض المزيد/).tap();
  await p.evaluate(() => scrollTo(0, 0));
  await tap("الحسابات");
  await tap("المبيعات");
  await p.locator("button.row").first().tap();
  await tap("معاينة وطباعة");
  await tap("معاينة المستند");
  await shot("long-document");
  const pdf = p.waitForEvent("download", { timeout: 25000 });
  await tap("تنزيل PDF");
  await (await pdf).saveAs("test-results/multipage.pdf");
  await p.goto(url);
  await p.addStyleTag({
    content: "html{filter:grayscale(1)}svg{visibility:hidden}",
  });
  await shot("grayscale");
  console.log("Owner flow OK");
} catch (e) {
  await shot("owner-failure");
  console.log((await p.locator("body").innerText()).slice(0, 800));
  throw e;
} finally {
  await browser.close();
  await Promise.all(servers.map((s) => s.close()));
}
