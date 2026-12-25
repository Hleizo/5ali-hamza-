import { chromium, webkit } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
fs.mkdirSync("test-results/design", { recursive: true });
for (const engine of [chromium, webkit]) {
  const browser = await engine.launch();
  const ctx = await browser.newContext({
    isMobile: true,
    hasTouch: true,
    viewport: { width: 390, height: 844 },
  });
  const p = await ctx.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.setDefaultTimeout(6000);
  const tap = (name) =>
    p.getByRole("button", { name, exact: true }).first().tap();
  async function shot(name, width = 390, height = 844) {
    await p.setViewportSize({ width, height });
    await p.waitForTimeout(550);
    await p.screenshot({
      path: "test-results/design/" + engine.name() + "-" + name + ".png",
    });
    assert.equal(
      await p.evaluate(
        () => document.documentElement.scrollWidth > innerWidth + 1,
      ),
      false,
      name,
    );
  }
  try {
    await p.clock.setFixedTime(new Date("2026-12-25T15:00:00Z"));
    await p.goto("http://127.0.0.1:4173/?demo");
    await p.locator(".balance").waitFor();
    await tap("الحسابات");
    await tap("التقارير");
    await p.locator(".due-notice").waitFor();
    await shot("global");
    await tap("إغلاق التذكير");
    await p.locator(".due-notice").waitFor({ state: "detached" });
    await shot("reports");
    await shot("reports-wide", 1440, 950);
    await shot("reports-narrow", 320, 710);
    await shot("reports-tablet", 920, 820);
    await p.setViewportSize({ width: 390, height: 844 });
    assert.equal(await p.locator(".ring-legend button").count(), 2);
    await p.locator(".bars button").nth(1).tap();
    await p.locator(".plot-values").getByText("300.000").waitFor();
    await tap("تتبّع الرصيد");
    await p.locator(".period-plot").getByText("960.000").waitFor();
    await p.locator(".line-plot input").press("Home");
    await p.locator(".period-plot").getByText("1,000.000").waitFor();
    await tap("الداخل");
    await p.locator(".cash-wheel").getByText("80.000").waitFor();
    await p.locator(".ring-legend button").first().tap();
    await p.locator(".cash-ring .transaction").first().waitFor();
    await shot("charts", 1366, 865);
    await p.locator(".filter-handle").tap();
    await p.locator('[name="تصنيف المصروف"]').selectOption("نقل");
    await p.locator(".outgoing").getByText("20.000").first().waitFor();
    await shot("period", 390, 844);
    await tap("يومي");
    await shot("planner");
    await shot("planner-wide", 1366, 870);
    await tap("الشهر التالي");
    await p
      .locator('button[aria-label="2027-01-25"][aria-pressed=true]')
      .waitFor();
    await tap("2027-01-10");
    await tap("+ موعد");
    assert.equal(
      await p.locator('[name="التاريخ"]').inputValue(),
      "2027-01-10",
    );
    await tap("رجوع");
    await tap("العودة لليوم");
    await shot("planner-small", 320, 710);
    await p.reload();
    await p.locator(".planner").waitFor();
    await p.waitForTimeout(1650);
    assert.equal(await p.locator(".due-notice").count(), 0);
    assert.deepEqual(errors, []);
    console.log(engine.name(), "activity passed");
  } catch (e) {
    await shot("activity-error");
    console.log((await p.locator("body").innerText()).slice(0, 600));
    throw e;
  } finally {
    await browser.close();
  }
}
