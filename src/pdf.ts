import { PDFDocument, rgb } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import type { Repository } from "./repository";
import type { PrintData } from "./print";
export async function makePDF(d: PrintData, repo: Repository) {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const [ar, en] = await Promise.all(
    ["arabic", "latin"].map(async (lang) =>
      pdf.embedFont(
        await (await fetch("/vendor/" + lang + ".ttf")).arrayBuffer(),
        { subset: false },
      ),
    ),
  );
  const ink = rgb(0.1, 0.15, 0.14),
    rule = rgb(0.77, 0.81, 0.79);
  const hex = /^#[0-9a-f]{6}$/i.test(d.color || "") ? d.color! : "#075b48";
  const channel = (i: number) => parseInt(hex.slice(i, i + 2), 16) / 255;
  const green = rgb(channel(1), channel(3), channel(5));
  let page = pdf.addPage([595, 842]),
    y = 793;
  const left = 40,
    right = 555,
    width = 515;
  const arabic = (s: string) => /[\u0600-\u06ff]/.test(s);
  const parts = (s: string) => s.split(/([\u0600-\u06ff]+)/g).filter(Boolean);
  const font = (s: string) => (arabic(s) ? ar : en);
  const sizeOf = (s: string, size: number) =>
    parts(s).reduce((n, p) => n + font(p).widthOfTextAtSize(p, size), 0);
  function draw(
    s: string,
    x: number,
    size = 11,
    color = ink,
    rtl = !d.english,
  ) {
    let pos = rtl ? x - sizeOf(s, size) : x;
    const runs = parts(s).map((p) =>
      arabic(s) && !arabic(p) ? p.replace(/^(\s*)(.*?)(\s*)$/, "$3$2$1") : p,
    );
    for (const p of arabic(s) ? runs.reverse() : runs) {
      page.drawText(p, { font: font(p), size, x: pos, y, color });
      pos += sizeOf(p, size);
    }
  }
  function wrap(s: string, w: number, size: number) {
    const lines: string[] = [];
    for (const paragraph of s.split("\n")) {
      let line = "";
      for (const word of paragraph.replace(/[\t\r]/g, " ").split(" ")) {
        if (line && sizeOf(line + " " + word, size) > w) {
          lines.push(line);
          line = "";
        }
        if (sizeOf(word, size) > w) {
          for (const c of word) {
            if (sizeOf(line + c, size) > w) {
              lines.push(line);
              line = "";
            }
            line += c;
          }
        } else line += (line ? " " : "") + word;
      }
      lines.push(line);
    }
    return lines;
  }
  function divider() {
    page.drawLine({
      start: { x: left, y },
      end: { x: right, y },
      color: rule,
      thickness: 0.65,
    });
  }
  function room(n: number, table = false) {
    if (y > 45 + n) return;
    page = pdf.addPage([595, 842]);
    y = 794;
    if (table) row(d.headers, true);
  }
  function text(s: string, size = 11, w = width) {
    for (const line of wrap(s, w, size)) {
      room(size * 1.7);
      draw(line, d.english ? left : right, size, size > 12 ? green : ink);
      y -= size * 1.72;
    }
  }
  async function image(id: string, max: number) {
    const blob = await repo.file(id);
    const bitmap = await createImageBitmap(blob),
      canvas = document.createElement("canvas");
    const ratio = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height));
    canvas.width = bitmap.width * ratio;
    canvas.height = bitmap.height * ratio;
    canvas
      .getContext("2d")!
      .drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const image = await pdf.embedPng(canvas.toDataURL()),
      dim = image.scaleToFit(max * 1.8, max);
    room(dim.height);
    page.drawImage(image, {
      x: d.english ? right - dim.width : left,
      y: y - dim.height,
      width: dim.width,
      height: dim.height,
    });
    return dim.height;
  }
  const start = y,
    logo = d.logo ? await image(d.logo, 54) : 0;
  text(d.company || d.title, 16, 390);
  if (d.company) text(d.title, 14, 390);
  y = Math.min(y, start - logo) - 12;
  for (const s of d.info) text(s);
  if (d.image) y -= (await image(d.image, 145)) + 8;
  function row(cells: string[], head = false) {
    const n = cells.length,
      unit = width / (n + 1),
      size = head ? 10.5 : 10;
    const lines = cells.map((c, i) =>
      wrap(String(c), unit * (i === 0 ? 2 : 1) - 10, size),
    );
    const count = Math.max(...lines.map((l) => l.length));
    if (!head) room(Math.min(610, count * 18 + 10), true);
    for (let j = 0; j < count; j++) {
      if (!head) room(23, true);
      lines.forEach((line, i) => {
        const pos = (i ? i + 1 : 0) * unit;
        draw(
          line[j] || "",
          d.english ? left + pos : right - pos,
          size,
          head ? green : ink,
        );
      });
      y -= 18;
    }
    divider();
    y -= 13;
  }
  y -= 16;
  room(65);
  row(d.headers, true);
  for (const r of d.rows) row(r);
  for (const [i, pair] of (d.summary || []).entries()) {
    room(45);
    if (i === d.summary!.length - 1) {
      divider();
      y -= 3;
      divider();
      y -= 18;
    }
    draw(pair[0], d.english ? left : right);
    draw(pair[1], d.english ? right : left, 11, ink, d.english);
    y -= 23;
  }
  y -= 10;
  text(d.footer, 10);
  pdf
    .getPages()
    .forEach((p, i) =>
      p.drawText(i + 1 + " / " + pdf.getPageCount(), {
        x: 275,
        y: 24,
        font: en,
        size: 9,
      }),
    );
  return new Blob([new Uint8Array(await pdf.save())], {
    type: "application/pdf",
  });
}
