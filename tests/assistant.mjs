import { chromium, webkit } from "playwright";
import assert from "node:assert/strict";
for (const engine of [chromium, webkit]) {
  const browser = await engine.launch();
  try {
    const ctx = await browser.newContext({
      hasTouch: true,
      isMobile: true,
      viewport: { width: 390, height: 844 },
    });
    const p = await ctx.newPage();
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.setDefaultTimeout(6500);
    const fab = p.locator(".ask-launcher"),
      panel = p.getByRole("dialog", { name: "اسأل دفتري" });
    const shot = async (name) => {
      await p.waitForTimeout(500);
      await p.screenshot({
        path: "test-results/design/" + engine.name() + "-ask-" + name + ".png",
      });
      assert.equal(
        await p.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        ),
        false,
      );
    };
    await p.goto("http://127.0.0.1:4173/?demo");
    await fab.waitFor();
    await shot("home");
    await ctx.setOffline(true);
    await fab.tap();
    await panel.waitFor();
    await shot("panel");
    await panel.getByText("كم معي بالصندوق اليوم؟").tap();
    await panel.getByText("960.000", { exact: true }).first().waitFor();
    await shot("answer");
    await panel.getByText("شركة النور", { exact: true }).first().tap();
    await panel.waitFor({ state: "detached" });
    await p.goBack();
    await panel.getByText("960.000", { exact: true }).first().waitFor();
    await panel
      .locator("input")
      .fill("إذا دفعت كل اللي عليّ لنهاية الشهر كم بضل معي؟");
    await panel.getByRole("button", { name: "بحث", exact: true }).tap();
    await panel.getByText("760.000", { exact: true }).first().waitFor();
    await p.setViewportSize({ width: 320, height: 454 });
    await shot("small");
    await panel.getByText("إغلاق").tap();
    await panel.waitFor({ state: "detached" });
    await p.setViewportSize({ width: 1366, height: 850 });
    await fab.tap();
    await shot("desktop");
    await p.goBack();
    await panel.waitFor({ state: "detached" });
    await p.setViewportSize({ width: 390, height: 844 });
    await p.getByRole("button", { name: "المزيد", exact: true }).tap();
    await shot("more");
    await p.getByRole("button", { name: "اسأل دفتري", exact: true }).tap();
    await p.getByText("كم معي بالصندوق اليوم؟").tap();
    await p.getByText("960.000", { exact: true }).first().waitFor();
    assert.equal(await fab.count(), 0);
    assert.deepEqual(errors, []);
    console.log(engine.name(), "assistant passed");
  } finally {
    await browser.close();
  }
}
