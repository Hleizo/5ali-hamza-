import { z } from "zod";
import { Decimal } from "decimal.js";

// Set before creating schemas so Zod skips its dynamic Function probe under CSP.
z.config({ jitless: true });
Decimal.set({ precision: 36, rounding: Decimal.ROUND_HALF_UP });
export const uid = () => crypto.randomUUID() as string;
export const digits = (s: string) =>
  s
    .replace(/[٠-٩۰-۹]/g, (c) => String(c.charCodeAt(0) & 15))
    .replace(/[٬,]/g, "")
    .replace("٫", ".");
export function dec(v: string | number) {
  const s = digits(String(v).trim()) || "0";
  if (!/^-?\d{0,12}(\.\d{1,12})?$/.test(s) || s === "-")
    throw Error("أدخل رقماً صحيحاً أو عشرياً");
  return new Decimal(s);
}
export function round(v: Decimal) {
  const n = v.round().toNumber();
  if (!Number.isSafeInteger(n)) throw Error("المبلغ كبير جداً");
  return n;
}
export const fils = (s: string | number) => round(dec(s).mul(1000));
export const value = (n: number) => new Decimal(n).div(1000).toFixed(3);
export const format = (n: number) =>
  (n < 0 ? "−" : "") + value(Math.abs(n)).replace(/\B(?=(\d{3})+\.)/g, ",");
export const now = () =>
  new Date().toLocaleString("sv-SE", { timeZone: "Asia/Amman" });
export const today = () => now().slice(0, 10);
export const shift = (s: string, d = 0, m = 0) => {
  const a = new Date(s + "T12:00Z");
  if (m) {
    const day = a.getUTCDate();
    a.setUTCDate(1);
    a.setUTCMonth(a.getUTCMonth() + m);
    const end = new Date(a);
    end.setUTCMonth(end.getUTCMonth() + 1, 0);
    a.setUTCDate(Math.min(day, end.getUTCDate()));
  }
  a.setUTCDate(a.getUTCDate() + d);
  return a.toISOString().slice(0, 10);
};
export const month = (s = today()) => s.slice(0, 7) + "-01";
export const end = (s = today()) => shift(shift(month(s), 0, 1), -1);
const str = z.string(),
  id = str.min(1),
  date = z.iso.date(),
  money = z.number().int(),
  base = z.object({ id, archived: z.boolean().optional() });
export const warehouse = base.extend({
  name: id,
  activity: id,
  location: str,
  track: z.boolean(),
  categories: str,
  units: str,
  fields: str,
});
export const account = base.extend({ name: id, w: str, bank: z.boolean() });
export const company = base.extend({
  name: id,
  company: str,
  phone: str,
  notes: str,
  terms: str,
  logo: str,
  color: str,
});
export const product = base.extend({
  w: id,
  name: id,
  sku: str,
  unit: id,
  price: str,
  cost: str,
  low: str,
  attrs: str,
});
export const line = z.object({
  product: str,
  name: str,
  qty: str,
  unit: str,
  price: str,
  cost: str,
  service: z.boolean(),
});
export const kinds = {
  open: "رصيد افتتاحي",
  ar: "ذمة عميل افتتاحية",
  ap: "ذمة مورد افتتاحية",
  sale: "فاتورة بيع",
  buy: "فاتورة شراء",
  expense: "مصروف",
  in: "قبض",
  out: "دفع",
  deposit: "إيداع المالك",
  withdraw: "سحب المالك",
  transfer: "تحويل مالي",
  count: "تسوية جرد",
  stock: "مخزون افتتاحي",
  move: "نقل مخزون",
  returnSale: "مرتجع بيع",
  returnBuy: "مرتجع شراء",
};
export type Kind = keyof typeof kinds;
const event = base.extend({
  kind: z.enum(Object.keys(kinds) as [Kind, ...Kind[]]),
  w: id,
  date,
  ref: id,
  contact: str,
  account: str,
  dest: str,
  notes: str,
  category: str,
  amount: money,
  due: z.union([date, z.literal("")]),
  lines: z.array(line),
  discount: money,
  tax: str,
  alloc: z.array(z.object({ id, amount: money })),
  method: str,
  external: str,
  file: str,
  parent: str,
  draft: z.boolean(),
  reversed: str,
  reason: str,
  installments: z.array(z.object({ date, amount: money })),
  initial: money,
});
export type Entry = z.infer<typeof event>;
export type Line = z.infer<typeof line>;
export const blankLine = (): Line => ({
  name: "",
  qty: "1",
  unit: "قطعة",
  price: "",
  product: "",
  cost: "",
  service: false,
});
export const blank = (kind: Kind, w: string, ref: string): Entry => ({
  id: uid(),
  kind,
  w,
  date: today(),
  ref,
  contact: "",
  account: "",
  dest: "",
  notes: "",
  category: "",
  amount: 0,
  due: "",
  lines: [],
  discount: 0,
  tax: "",
  alloc: [],
  method: "نقدي",
  external: "",
  file: "",
  parent: "",
  draft: false,
  reversed: "",
  reason: "",
  installments: [],
  initial: 0,
});
const task = base.extend({
  title: id,
  type: str,
  date,
  time: str,
  priority: str,
  notes: str,
  repeat: str,
  lead: str,
  w: str,
  contact: str,
  invoice: str,
  done: z.boolean(),
  estimate: money,
});
const file = z.object({
  id,
  name: id,
  type: id,
  hash: id,
  text: str,
  w: str.optional(),
});
const doc = base.extend({
  title: id,
  kind: str,
  recipient: str,
  brand: str,
  logo: str,
  image: str,
  language: str,
  description: str,
  rows: z.array(z.array(str)),
  sections: str,
  footer: str,
  notes: str,
  product: str,
  w: str,
  entry: str,
  from: str,
  to: str,
  version: money,
  created: str,
  snapshot: str,
});
const profile = company.extend({
  owner: str,
  title: id,
  tax: str,
  prefix: str,
  next: money,
  locked: str,
  alerts: z.boolean(),
  suggest: z.boolean(),
  arabic: z.boolean(),
  footer: str,
});
export const schema = z.object({
  version: z.literal(1),
  rev: money,
  profile,
  warehouses: z.array(warehouse),
  accounts: z.array(account),
  contacts: z.array(company),
  products: z.array(product),
  entries: z.array(event),
  tasks: z.array(task),
  files: z.array(file),
  docs: z.array(doc),
  audit: z.array(
    z.object({
      at: id,
      actor: str,
      action: id,
      before: str,
      after: str,
      reason: str,
      key: id,
    }),
  ),
  seen: z.array(str),
});
export type Book = z.infer<typeof schema>;
export type Task = z.infer<typeof task>;
export type Product = z.infer<typeof product>;
export type Company = z.infer<typeof company>;
export type Doc = z.infer<typeof doc>;
export type Warehouse = z.infer<typeof warehouse>;
export const newWarehouse = (): Warehouse => ({
  id: uid(),
  name: "",
  activity: "",
  location: "",
  track: true,
  units: "قطعة، صندوق، متر",
  fields: "",
  categories: "إيجار، كهرباء، نقل، صيانة، أجور",
});
export const newCompany = (): Company => ({
  id: uid(),
  name: "",
  company: "",
  phone: "",
  notes: "",
  terms: "",
  logo: "",
  color: "#075b48",
});
export const empty = (): Book => ({
  version: 1,
  rev: 0,
  profile: {
    ...newCompany(),
    name: "دفتري",
    owner: "",
    title: "دفتري",
    tax: "",
    prefix: "INV",
    next: 1,
    locked: "",
    alerts: true,
    suggest: true,
    arabic: false,
    footer: "",
  },
  warehouses: [],
  accounts: [],
  contacts: [],
  products: [],
  entries: [],
  tasks: [],
  files: [],
  docs: [],
  audit: [],
  seen: [],
});
export const split = (s: string) =>
  s
    .split(/[،,\n]/)
    .map((v) => v.trim())
    .filter(Boolean);
export const by = <T extends { id: string }>(ls: T[], id: string) =>
  ls.find((x) => x.id === id);
export const active = <T extends { archived?: boolean }>(ls: T[]) =>
  ls.filter((x) => !x.archived);
export const scope = (w: string) => (x: { w: string }) => !w || x.w === w;
export const sum = <T>(ls: T[], fn: (x: T) => number) =>
  ls.reduce((a, x) => a + fn(x), 0);
export function number(b: Book, k: Kind) {
  let n = b.profile.next;
  const p =
    k === "sale"
      ? b.profile.prefix
      : k === "buy"
        ? "PUR"
        : k === "in"
          ? "RC"
          : k === "out"
            ? "PV"
            : "J";
  while (b.entries.some((e) => e.ref === p + "-" + n)) n++;
  return p + "-" + n;
}
