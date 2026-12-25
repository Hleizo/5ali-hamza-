import { blankLine, digits } from "./model";
export function extract(text: string) {
  const clean = digits(text.replace(/[\u200e\u200f]/g, "")).trim(),
    rows = clean.split(/\r?\n/);
  const company =
    rows.find((x) => /شركة|مؤسسة|company|ltd/i.test(x))?.trim() || "";
  const ref =
    clean.match(
      /(?:invoice\s*(?:no\.?)?|فاتورة\s*(?:رقم)?|رقم الفاتورة|ref)\s*[:#-]?\s*([A-Z0-9][\w/-]*)/i,
    )?.[1] || "";
  const m = clean.match(/(\d{1,4})[-/.](\d{1,2})[-/.](\d{1,4})/);
  const date = m
    ? (m[1].length === 4 ? [m[1], m[2], m[3]] : [m[3], m[2], m[1]])
        .map((n) => n.padStart(2, "0"))
        .join("-")
    : "";
  const total =
    clean.match(
      /(?:grand total|total|الإجمالي|الاجمالي|المجموع)[^\d\n]*(\d+(?:\.\d+)?)/i,
    )?.[1] || "";
  const tax =
    clean.match(/(?:ضريبة|tax|vat)\D*?(\d+(?:\.\d+)?)\s*%/i)?.[1] || "";
  const lines = rows.flatMap((row) => {
    const x = row.match(
      /^(.+?)\s+(\d+(?:\.\d+)?)\s*(?:[x×*]|\s)\s*(\d+(?:\.\d+)?)(?:\s+\d+(?:\.\d+)?)?$/,
    );
    return x ? [{ ...blankLine(), name: x[1], qty: x[2], price: x[3] }] : [];
  });
  return { company, date, ref, total, tax, lines };
}
