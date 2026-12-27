import fs from "node:fs";
import assert from "node:assert/strict";
import { chromium, webkit } from "playwright";
fs.mkdirSync("test-results", { recursive: true });
const url = "http://127.0.0.1:4173";
for (const engine of [chromium, webkit]) {
  const browser = await engine.launch({ headless: true });
  try {
    const ctx = await browser.newContext({
      isMobile: true,
      hasTouch: true,
      viewport: { width: 390, height: 844 },
      reducedMotion: "reduce",
      timezoneId: "Asia/Amman",
    });
    const p = await ctx.newPage();
    p.setDefaultTimeout(7000);
    const errors = [];
    p.on("pageerror", (err) => {
      errors.push(err.message);
      console.error(err.message);
    });
    p.on("console", (msg) => {
      if (msg.type() === "error") console.log(msg.text().slice(0, 250));
    });
    p.on("request", (req) => {
      if (!req.url().startsWith(url) && /^https?:/.test(req.url()))
        errors.push("external request");
    });
    const tap = async (label) =>
      p.getByRole("button", { name: label, exact: true }).first().tap();
    const shot = async (name, width = 390, height = 844) => {
      await p.setViewportSize({ width, height });
      await p.evaluate(() => document.fonts.ready);
      await p.waitForTimeout(180);
      await p.screenshot({
        path: "test-results/" + engine.name() + "-" + name + ".png",
      });
      assert.equal(
        await p.evaluate(
          () => document.documentElement.scrollWidth > innerWidth + 1,
        ),
        false,
        "overflow " + name,
      );
    };
    try {
      await (await import("./browser-api.mjs")).loggedOut(p);
      await p.goto(url);
      await p.getByText("تسجيل الدخول").waitFor();
      await shot("setup");
      await tap("جرّب بيانات تجريبية");
      await p.getByText("960.000").first().waitFor();
      for (const width of [320, 360, 390, 430])
        await shot("home" + width, width);
      await p.locator("button.warehouse").tap();
      await shot("picker");
      await p.goBack();
      await p.locator("dialog").waitFor({ state: "detached" });
      await p.locator(".balance").tap();
      await shot("cash");
      await tap("المتاح بعد سداد المستحقات");
      await p.getByText("760.000").first().waitFor();
      await tap("الرئيسية");
      await p.getByText("شركة النور", { exact: true }).first().tap();
      await shot("received");
      await p.getByText("شركة النور", { exact: true }).last().tap();
      await shot("invoice");
      await tap("معاينة وطباعة");
      await tap("معاينة المستند");
      await shot("preview");
      const download = p.waitForEvent("download", { timeout: 18000 });
      await tap("تنزيل PDF");
      await (await download).saveAs("test-results/" + engine.name() + ".pdf");
      await p.goBack();
      await tap("يومي");
      await shot("manager");
      await tap("المزيد");
      await tap("الإدارة");
      await shot("admin");
      await tap("إضافة");
      await shot("add");
      await tap("قبض");
      await p.locator('[name="الشركة"]').selectOption("c");
      await p.locator('[name="المبلغ"]').fill("١٥٠");
      await shot("keyboard", 390, 510);
      await tap("مراجعة القبض");
      await p
        .getByText(/المبلغ أكبر/)
        .first()
        .waitFor();
      await p.locator('[name="المبلغ"]').fill("٥٠");
      await tap("مراجعة القبض");
      await tap("تسجيل القبض");
      await tap("عرض الحركة");
      await tap("الرئيسية");
      await p.getByText("1,010.000").waitFor();
      await p.reload();
      await p.getByText("1,010.000").waitFor();
      await p.evaluate(
        () => (document.documentElement.style.fontSize = "200%"),
      );
      await shot("scaled", 320);
      assert.deepEqual(errors, []);
      console.log(engine.name(), "passed");
    } catch (e) {
      await p.screenshot({
        path: "test-results/" + engine.name() + "-failed.png",
      });
      console.error((await p.locator("body").innerText()).slice(0, 800));
      throw e;
    }
  } finally {
    await browser.close();
  }
}
