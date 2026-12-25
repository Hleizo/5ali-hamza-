import { mkdirSync, copyFileSync, cpSync } from "node:fs";
import { readFileSync, writeFileSync } from "node:fs";
import wawoff from "wawoff2";
import sharp from "sharp";
mkdirSync("public/vendor", { recursive: true });
const copy = (a, b = a.split("/").at(-1)) =>
  copyFileSync("node_modules/" + a, "public/vendor/" + b);
copy("@fontsource/ibm-plex-sans-arabic/LICENSE", "Plex-LICENSE.txt");
for (const lang of ["ara", "eng"])
  copy(
    "@tesseract.js-data/" +
      lang +
      "/4.0.0_best_int/" +
      lang +
      ".traineddata.gz",
  );
for (const simd of ["", "-simd"])
  copy("tesseract.js-core/tesseract-core" + simd + "-lstm.wasm.js");
copy("tesseract.js/dist/worker.min.js");
copy("pdfjs-dist/legacy/build/pdf.worker.min.mjs");
for (const dir of ["standard_fonts", "wasm"])
  cpSync("node_modules/pdfjs-dist/" + dir, "public/vendor/" + dir, {
    recursive: true,
  });
for (const weight of [400, 500, 600])
  for (const lang of ["arabic", "latin"]) {
    const font = "ibm-plex-sans" + (lang === "arabic" ? "-arabic" : "");
    copy(
      "@fontsource/" +
        font +
        "/files/" +
        font +
        "-" +
        lang +
        "-" +
        weight +
        "-normal.woff2",
      lang + weight + ".woff2",
    );
  }
for (const lang of ["arabic", "latin"])
  writeFileSync(
    "public/vendor/" + lang + ".ttf",
    await wawoff.decompress(
      readFileSync("public/vendor/" + lang + "400.woff2"),
    ),
  );
for (const size of [180, 192, 512])
  await sharp("public/mark.svg", { density: 600 })
    .resize(size)
    .png()
    .toFile("public/" + size + ".png");
