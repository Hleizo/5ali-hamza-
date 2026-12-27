import { chromium } from "playwright";
import fs from "node:fs";
import assert from "node:assert/strict";
fs.mkdirSync("test-results/design", { recursive: true });
const browser = await chromium.launch();
const ctx = await browser.newContext({
  viewport: { width: 1366, height: 900 },
  hasTouch: true,
});
const p = await ctx.newPage(),
  url = "http://127.0.0.1:4173";
p.setDefaultTimeout(5000);
const errors = [];
p.on("pageerror", (err) => errors.push(err.message));
const tap = (name) =>
  p.getByRole("button", { name, exact: true }).first().click();
async function shot(name, width = 390, height = 844, wait = 440) {
  await p.setViewportSize({ width, height });
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(wait);
  await p.screenshot({ path: "test-results/design/" + name + ".png" });
  const overflow = await p.evaluate(
    () => document.documentElement.scrollWidth > innerWidth + 1,
  );
  if (overflow) errors.push(name + " overflows");
}
const touch = await ctx.newCDPSession(p);
async function swipe(selector, dx, dy) {
  const box = await p.locator(selector).boundingBox();
  assert.ok(box);
  const x = box.x + box.width * 0.5,
    y = box.y + box.height * 0.5;
  for (let i = 0; i <= 10; i++) {
    await touch.send("Input.dispatchTouchEvent", {
      type: i === 0 ? "touchStart" : "touchMove",
      touchPoints: [{ x: x + (dx * i) / 10, y: y + (dy * i) / 10 }],
    });
  }
  await touch.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
}
try {
  await (await import("./browser-api.mjs")).loggedOut(p);
  await p.goto(url);
  await p.getByText("تسجيل الدخول").waitFor();
  await shot("setup-wide", 1366, 900, 1450);
  await shot("setup");
  await shot("setup-small", 320, 690);
  assert.ok(
    await p
      .locator(".studio")
      .evaluate((el) =>
        el
          .getAnimations({ subtree: true })
          .some((animation) => animation.playState === "running"),
      ),
  );
  await tap("إيقاف الحركة");
  await p.locator(".studio.paused").waitFor();
  await swipe(".studio-art", 70, 2);
  await p.getByRole("heading", { name: "حساباتك تحت عينك" }).waitFor();
  assert.equal(
    await p.locator(".studio-art").evaluate((e) => getComputedStyle(e).opacity),
    "1",
  );
  await tap("تشغيل الحركة");
  await shot("studio-two", 1220, 810, 1200);
  await tap("التالي");
  await shot("studio-three", 390, 844, 950);
  await tap("جرّب بيانات تجريبية");
  await p.locator(".balance").waitFor();
  await shot("home", 390, 844, 900);
  await shot("home-small", 320, 710);
  await shot("home-wide", 1440, 900);
  await shot("home-tablet", 920, 770);
  await p.setViewportSize({ width: 390, height: 844 });
  await tap("مقارنة الأرصدة");
  await shot("expanded");
  await tap("الذمم");
  await p.getByRole("heading", { name: "الذمم الحالية" }).waitFor();
  await tap("الصندوق");
  await tap("إخفاء المبالغ");
  await shot("hidden");
  assert.ok(
    await p
      .locator(".vault .money > *")
      .evaluateAll(
        (fields) =>
          fields.length > 0 &&
          fields.every(
            (field) => getComputedStyle(field).visibility === "hidden",
          ),
      ),
  );
  await tap("إظهار المبالغ");
  await tap("مقارنة الأرصدة");
  await tap("الحسابات");
  await shot("accounts");
  await tap("الصندوق");
  await shot("cash");
  await tap("إضافة");
  await shot("add");
  await swipe(".sheet-grip", 0, 145);
  await p.locator("dialog").waitFor({ state: "detached" });
  await tap("إضافة");
  await tap("إغلاق");
  await p.locator("dialog").waitFor({ state: "detached" });
  await tap("إضافة");
  await tap("مصروف");
  await shot("expense");
  await tap("رجوع");
  await tap("يومي");
  await shot("manager");
  await tap("التقويم");
  await shot("calendar");
  await tap("المزيد");
  await tap("الإدارة");
  await shot("admin");
  await shot("admin-wide", 1440, 900);
  await p.emulateMedia({ reducedMotion: "reduce" });
  await tap("الرئيسية");
  await p.locator(".vault").waitFor();
  await shot("reduced", 390, 844);
  assert.equal(await p.evaluate(() => document.getAnimations().length), 0);
  await tap("إضافة");
  await p.keyboard.press("Escape");
  await p.locator("dialog").waitFor({ state: "detached" });
  await tap("إضافة قبض");
  await p.locator(".large").waitFor();
  assert.deepEqual(errors, []);
  console.log("Design checks passed");
} finally {
  await browser.close();
}
