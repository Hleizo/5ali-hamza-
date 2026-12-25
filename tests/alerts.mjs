import assert from "node:assert/strict";
import { chromium } from "playwright";
const browser = await chromium.launch();
try {
  for (const mode of ["editor", "sheet"]) {
    const p = await browser.newPage({
      isMobile: true,
      hasTouch: true,
      viewport: { width: 390, height: 844 },
    });
    p.setDefaultTimeout(6500);
    const tap = (name) =>
      p.getByRole("button", { name, exact: true }).first().tap();
    await p.clock.setFixedTime(new Date("2026-12-25T11:00:00Z"));
    await p.goto("http://127.0.0.1:4173/?demo");
    await p.locator(".balance").waitFor();
    if (mode === "editor") {
      await tap("يومي");
      await tap("+ مهمة");
      await p.locator('[name="العنوان"]').fill("مسودة تذكير");
    } else await tap("إضافة");
    assert.equal(await p.locator(".due-notice").count(), 0);
    await p.clock.setFixedTime(new Date("2026-12-25T13:01:00Z"));
    await p.evaluate(() =>
      document.dispatchEvent(new Event("visibilitychange")),
    );
    await p.locator(".due-notice").waitFor();
    if (mode === "editor") {
      await tap("إغلاق التذكير");
      await p.locator(".due-notice").waitFor({ state: "detached" });
      let guarded = false;
      p.on("dialog", (d) => {
        guarded = true;
        void d.dismiss();
      });
      await tap("رجوع");
      assert.equal(guarded, true);
      assert.equal(
        await p.locator('[name="العنوان"]').inputValue(),
        "مسودة تذكير",
      );
    } else {
      await p.locator("dialog .due-notice").waitFor();
      await tap("عرض يومي");
      await p.locator(".planner").waitFor();
      await p.evaluate(() =>
        document.dispatchEvent(new Event("visibilitychange")),
      );
      await p.waitForTimeout(1400);
      assert.equal(await p.locator(".due-notice").count(), 0);
    }
    console.log(mode, "reminder passed");
    await p.close();
  }
} finally {
  await browser.close();
}
