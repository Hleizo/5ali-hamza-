import fs from "node:fs";
import { createCanvas } from "@napi-rs/canvas";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
for (const name of process.argv.slice(2)) {
  const loading = getDocument({
    data: new Uint8Array(fs.readFileSync("test-results/" + name + ".pdf")),
  });
  const pdf = await loading.promise;
  console.log(name, pdf.numPages);
  const page = await pdf.getPage(1);
  const viewport = page.getViewport({ scale: 1 });
  const canvas = createCanvas(
    Math.ceil(viewport.width),
    Math.ceil(viewport.height),
  );
  await page.render({
    canvas,
    canvasContext: canvas.getContext("2d"),
    viewport,
  }).promise;
  fs.writeFileSync(
    "test-results/" + name + "-print.png",
    canvas.toBuffer("image/png"),
  );
  await loading.destroy();
}
