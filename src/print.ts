import { Book, Doc, Entry, by, format, sum, scope, dec, round } from "./model";
import { Ledger, itemTotal, inRange, totals } from "./accounting";
export const templates = {
  invoice: "فاتورة",
  quote: "عرض سعر",
  receipt: "سند دفع أو قبض",
  statement: "كشف حساب",
  sheet: "ورقة مواصفات",
};
export interface PrintData {
  title: string;
  info: string[];
  headers: string[];
  rows: string[][];
  footer: string;
  english: boolean;
  logo?: string;
  image?: string;
  color?: string;
  summary?: string[][];
  company?: string;
}
export function createPrint(b: Book, l: Ledger, d: Doc): PrintData {
  const english = d.language === "English",
    tr = (a: string, s: string) => (english ? s : a);
  const recipient = by(b.contacts, d.recipient),
    brand = by(b.contacts, d.brand) || b.profile,
    e = by(b.entries, d.entry);
  const invoice = d.kind === "invoice",
    receipt = d.kind === "receipt",
    quote = d.kind === "quote";
  const identity = invoice || receipt ? b.profile : brand;
  const info = [
    tr("إلى", "To") +
      " " +
      (recipient?.name || "") +
      " " +
      (recipient?.company || "") +
      " " +
      (recipient?.phone || ""),
    by(b.warehouses, d.w)?.name || "",
    e?.date || d.created,
    e?.ref || "",
    d.product,
    d.description,
  ].filter(Boolean);
  const out: PrintData = {
    title: d.title,
    company: [identity.name, identity.company, identity.phone]
      .filter(Boolean)
      .join(" · "),
    color: brand.color,
    logo: invoice || receipt ? identity.logo : d.logo || brand.logo,
    image: d.image,
    info,
    headers: english
      ? ["Specification", "Value", "Unit"]
      : ["المواصفة", "القيمة", "الوحدة"],
    rows: d.rows,
    summary: [],
    footer: [d.sections, d.notes, d.footer].filter(Boolean).join("\n"),
    english,
  };
  const fmt = (n: number) => format(n) + (english ? " JOD" : " د.أ");
  const header = english
    ? ["Item", "Quantity", "Unit", "Price", "Total"]
    : ["البند", "الكمية", "الوحدة", "السعر", "الإجمالي"];
  if (invoice && e) {
    out.headers = header;
    out.rows = e.lines.map((x) => [
      x.name,
      x.qty,
      x.unit,
      x.price,
      format(itemTotal(x)),
    ]);
    const debt = l.debts.get(e.id);
    out.summary = [
      [tr("الخصم", "Discount"), fmt(e.discount)],
      [tr("الضريبة", "Tax"), fmt(totals(e).tax)],
      [tr("المجموع", "Total"), fmt(e.amount)],
      [tr("المدفوع", "Paid"), fmt(debt?.paid || 0)],
      [tr("المتبقي", "Balance"), fmt(debt?.left || 0)],
    ];
  } else if (receipt && e) {
    out.headers = english ? ["Invoice", "Amount"] : ["الفاتورة", "المبلغ"];
    out.rows = e.alloc.map((a) => [
      by(b.entries, a.id)?.ref || "",
      fmt(a.amount),
    ]);
    out.summary = [
      [
        e.kind === "in" ? tr("المقبوض", "Received") : tr("المدفوع", "Paid"),
        fmt(e.amount),
      ],
    ];
  } else if (quote) {
    out.headers = header;
    let total = 0;
    out.rows = d.rows.map((row) => {
      const item = row[0] ?? "";
      const q = row[1] ?? "0";
      const unit = row[2] ?? "";
      const price = row[3] ?? "0";
      const cost = round(dec(q).mul(dec(price)).mul(1000));
      total += cost;
      return [item, q, unit, price, format(cost)];
    });
    out.summary = [[tr("الإجمالي", "Total"), fmt(total)]];
  } else if (d.kind === "statement") {
    const filtered = l.events
      .filter(scope(d.w))
      .filter((x) => x.contact === d.recipient);
    const change = (x: Entry) =>
      sum(
        l.journal.filter((j) => j.e === x && ["ar", "ap"].includes(j.code)),
        (j) => j.amount,
      );
    const opening = sum(
      filtered.filter((x) => x.date < d.from),
      change,
    );
    let balance = opening;
    out.info.push(d.from + " — " + d.to);
    out.headers = english
      ? ["Date", "Reference", "Debit", "Credit", "Balance"]
      : ["التاريخ", "المرجع", "مدين", "دائن", "الرصيد"];
    out.rows = [
      [d.from, tr("افتتاحي", "Opening"), "", "", format(opening)],
      ...filtered.filter(inRange(d.from, d.to)).map((x) => {
        const n = change(x);
        balance += n;
        return [
          x.date,
          x.ref,
          n > 0 ? format(n) : "",
          n < 0 ? format(-n) : "",
          format(balance),
        ];
      }),
    ];
    out.summary = [[tr("صافي الرصيد", "Net balance"), fmt(balance)]];
  }
  return out;
}
