import { chromium } from "playwright";
import { PDFDocument } from "pdf-lib";
const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
  });
  const p = await ctx.newPage();
  p.on("console", (m) => console.log(m.text().slice(0, 180)));
  p.on("pageerror", (e) => console.log(e.message));
  p.on("requestfailed", (r) => console.log(r.url().slice(0, 110)));
  const tap = (s) =>
    p.getByRole("button", { name: s, exact: true }).first().tap();
  await p.goto("http://127.0.0.1:4173/?demo");
  await p.waitForFunction(() => navigator.serviceWorker.controller != null);
  await ctx.setOffline(true);
  const png = await p.evaluate(async () => {
    await document.fonts.ready;
    const canvas = document.createElement("canvas");
    canvas.width = 1050;
    canvas.height = 480;
    const g = canvas.getContext("2d");
    g.fillStyle = "white";
    g.fillRect(0, 0, 1050, 480);
    g.fillStyle = "black";
    g.font = "52px Plex";
    g.textAlign = "center";
    g.fillText("شركة النور", 525, 100);
    g.fillText("Invoice #ZX-486", 525, 210);
    g.fillText("Total 36.000", 525, 340);
    return canvas.toDataURL();
  });
  const pdf = await PDFDocument.create();
  pdf.addPage([525, 240]).drawImage(await pdf.embedPng(png), {
    x: 0,
    y: 0,
    width: 525,
    height: 240,
  });
  await tap("إضافة");
  await tap("تصوير فاتورة");
  await p
    .locator("input[type=file]")
    .last()
    .setInputFiles({
      name: "scan.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from(await pdf.save()),
    });
  await p.waitForFunction(
    () =>
      document.querySelector("main details:last-of-type p")?.textContent?.trim()
        .length > 0,
    null,
    { timeout: 26000 },
  );
  const result = await p.locator("main details:last-of-type p").textContent();
  console.log(
    "Synthetic scan read offline",
    result,
    result.includes("النور"),
    result.includes("ZX-486"),
    result.includes("36"),
  );
} catch (error) {
  console.log(
    (await browser.contexts()[0].pages()[0].locator("body").innerText()).slice(
      0,
      650,
    ),
  );
  throw error;
} finally {
  await browser.close();
}
