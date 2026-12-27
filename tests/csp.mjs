import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { chromium } from "playwright";

const origin = "http://127.0.0.1:4173";
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ serviceWorkers: "block" });
  page.setDefaultTimeout(10000);
  const violations = [];
  page.on("pageerror", (error) => violations.push(error.message));
  await page.exposeFunction("recordViolation", (issue) =>
    violations.push(issue),
  );
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (event) => {
      window.recordViolation({
        blocked: event.blockedURI,
        directive: event.effectiveDirective,
        source: event.sourceFile,
        line: event.lineNumber,
        column: event.columnNumber,
      });
    });
  });
  // Permit the inline bootstrap scripts in this static export by their exact
  // hashes. Apply the policy only to the test browser's document responses.
  await page.route(origin + "/**", async (route) => {
    if (route.request().resourceType() !== "document") return route.continue();
    const response = await route.fetch();
    const html = await response.text();
    const hashes = Array.from(
      html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi),
      ([, body]) =>
        body &&
        "'sha256-" + createHash("sha256").update(body).digest("base64") + "'",
    ).filter(Boolean);
    await route.fulfill({
      response,
      headers: {
        ...response.headers(),
        "content-security-policy": "script-src 'self' " + hashes.join(" "),
      },
    });
  });
  await (await import("./browser-api.mjs")).loggedOut(page);
  await page.goto(origin);
  await page.locator(".studio").waitFor();
  await page.goto(origin + "/?demo");
  await page.locator(".balance").getByText("960.000").waitFor();
  await page.reload();
  await page.locator(".balance").getByText("960.000").waitFor();
  await page.goto(origin + "/manager/?demo");
  await page.locator(".planner").waitFor();
  await page.goto(origin + "/admin/?demo");
  await page.locator(".directory").first().waitFor();
  assert.deepEqual(violations, []);
  console.log("Production pages loaded without CSP violations");
} finally {
  await browser.close();
}
