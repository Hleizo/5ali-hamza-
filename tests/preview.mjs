import { chromium } from "playwright";
import fs from "node:fs/promises";

// Record a local walkthrough in a fresh browser, using only the demo book.
const browser = await chromium.launch();
const viewport = { width: 412, height: 892 };
const dir = "test-results/design";
try {
  const ctx = await browser.newContext({
    viewport,
    hasTouch: true,
    isMobile: true,
    timezoneId: "Asia/Amman",
    locale: "ar-JO",
    recordVideo: { dir, size: viewport },
  });
  const page = await ctx.newPage();
  const recording = page.video();
  const hold = (ms) => page.waitForTimeout(ms);
  async function tap(name, ms = 1100) {
    await page.getByRole("button", { name, exact: true }).first().tap();
    await hold(ms);
  }
  page.setDefaultTimeout(8000);
  await page.goto("http://127.0.0.1:4173/");
  await page.locator(".studio").waitFor();
  await hold(2400);
  await tap("التالي", 1750);
  await tap("التالي", 1750);
  await tap("جرّب بيانات تجريبية", 300);
  await page.locator(".vault").waitFor();
  await hold(1750);
  await tap("مقارنة الأرصدة", 1550);
  await tap("الذمم", 1300);
  await tap("مقارنة الأرصدة", 800);
  await tap("يومي", 1250);
  await tap("التقويم", 1450);
  await tap("إضافة");
  await tap("قبض", 850);
  await page.locator('[name="الشركة"]').selectOption("c");
  await hold(400);
  await page.locator('[name="المبلغ"]').pressSequentially("50", { delay: 145 });
  await hold(600);
  await tap("مراجعة القبض", 1400);
  await tap("تسجيل القبض", 1350);
  const mark = await page.locator(".success-art svg").boundingBox();
  if (!mark || Math.abs(mark.x + mark.width / 2 - viewport.width / 2) > 1)
    throw Error("Save confirmation is off center");
  await page.screenshot({ path: dir + "/saved.png" });
  await tap("الرئيسية", 1900);
  await page.locator(".balance").getByText("1,010.000").waitFor();
  await ctx.close();
  const target = dir + "/daftari-mobile.webm";
  await fs.rename(await recording.path(), target);
  console.log(target);
} finally {
  await browser.close();
}
