import { z } from "zod";
import { isDeepStrictEqual as equal } from "node:util";
import {
  schema,
  type Book,
  type Entry,
  empty,
  value,
  dec,
  by,
} from "../domain/model.js";
import { check, validate, ledger, type Ledger } from "../domain/accounting.js";

export const lists = [
  "warehouses",
  "accounts",
  "products",
  "contacts",
  "tasks",
  "files",
  "entries",
  "docs",
] as const;

const patch = schema
  .omit({ version: true, rev: true })
  .partial()
  .extend({ retire: z.array(z.uuid()).optional() })
  .strict();
export const command = z
  .object({
    rev: z.number().int().nonnegative(),
    key: z.uuid(),
    action: z.string().trim().min(1).max(200),
    reason: z.string().max(2000).optional(),
    patch,
    importing: z.boolean().optional(),
  })
  .strict();
export type Command = z.infer<typeof command>;
export const balances = (l: Ledger) => ({
  cash: Object.fromEntries([...l.cash].filter(([, n]) => n !== 0)),
  debts: Object.fromEntries(
    [...l.debts].map(([id, d]) => [id, [d.left, d.paid, d.returned]]),
  ),
  stock: Object.fromEntries(
    [...l.stock].map(([id, s]) => [id, [s.qty.toFixed(), s.worth]]),
  ),
});
export function serialize(l: Ledger) {
  return {
    ...balances(l),
    events: l.events.map((e) => e.id),
    missing: l.missing.map((e) => e.id),
    journal: l.journal.map((j) => [j.e.id, j.code, j.amount]),
    movements: l.movements.map((m) => [m.e.id, m.id, m.qty, m.amount]),
  };
}
export function unpack(data: Record<string, unknown>) {
  const raw = JSON.parse(JSON.stringify(data), (_k, v) =>
    v === null ? "" : v,
  );
  const b = empty();
  b.rev = raw.rev;
  if (raw.profile)
    b.profile = { ...raw.profile, id: raw.profile.id || b.profile.id };
  for (const k of [...lists, "seen", "audit"] as const) b[k] = raw[k] || [];
  b.entries.push(...(raw.drafts || []));
  const book = schema.parse(b);
  const l = ledger(book);
  check(
    equal(balances(l), data.balances),
    "تعذّرت مطابقة الأرصدة مع قاعدة البيانات",
  );
  return { book, ledger: serialize(l) };
}
const numeric = (n: string) => (n ? dec(n).toFixed() : "");
function posting(e: Entry, child?: Entry) {
  const paid = (x: { amount: number }) => ({ ...x, amount: value(x.amount) });
  return {
    ...e,
    amount: value(e.amount),
    discount: value(e.discount),
    initial: value(e.initial),
    tax: numeric(e.tax),
    alloc: e.alloc.map(paid),
    installments: e.installments.map(paid),
    lines: e.lines.map((x) => ({
      ...x,
      qty: numeric(x.qty),
      price: numeric(x.price) || "0",
      cost: numeric(x.cost),
    })),
    child: child ? { id: child.id, ref: child.ref, parent: e.id } : undefined,
  };
}
export function prepare(current: Book, c: Command, sizes: Map<string, number>) {
  const d = c.patch,
    b = structuredClone(current);
  const importing = !!c.importing;
  check(
    !importing || (!current.rev && !lists.some((k) => current[k].length)),
    "الاستيراد يحتاج دفتراً فارغاً",
  );
  check(!d.audit || importing, "لا يمكن تعديل سجل المراجعة");
  const retire = new Set(d.retire);
  b.tasks = b.tasks.filter((t) => !retire.has(t.id));
  const before: Record<string, unknown> = {};
  for (const k of lists) {
    const items = d[k] ?? [];
    const map = new Map<string, { id: string }>();
    for (const row of b[k]) map.set(row.id, row);
    const touched = new Set<string>();
    for (const row of items) {
      check(
        z.uuid().safeParse(row.id).success && !touched.has(row.id),
        "معرّف مكرر أو غير صالح",
      );
      touched.add(row.id);
      const old = map.get(row.id);
      if (old) {
        before[row.id] = old;
        check(k !== "docs", "احفظ نسخة جديدة من المستند");
        if (k === "accounts" || k === "products")
          check(
            "w" in old && "w" in row && old.w === row.w,
            "لا يمكن نقل السجل بين المستودعات",
          );
        if (k === "files")
          check(
            equal({ ...old, text: "" }, { ...row, text: "" }),
            "لا يمكن تغيير بيانات الملف",
          );
      }
      map.set(row.id, row);
    }
    Object.assign(b, { [k]: [...map.values()] });
  }
  if (d.profile) {
    before.profile = current.profile;
    b.profile = d.profile;
  }
  b.seen = [...new Set([...b.seen, ...(d.seen ?? [])])];
  const skus = new Set<string>();
  for (const p of b.products)
    if (p.sku) {
      const key = p.w + ":" + p.sku;
      check(!skus.has(key), "رمز الصنف مكرر");
      skus.add(key);
    }

  validate(b);
  const drafts: Entry[] = [],
    links: { id: string; file: string }[] = [],
    postings: object[] = [];
  const added = (d.entries ?? []).filter(
    (e) => !by(current.entries, e.id) || by(current.entries, e.id)?.draft,
  );
  const children = new Map<string, Entry>();
  for (const e of added)
    if (!e.draft && e.parent && ["in", "out"].includes(e.kind)) {
      check(
        !children.has(e.parent) &&
          added.some(
            (x) => x.id === e.parent && x.initial === e.amount && e.amount > 0,
          ),
        "الدفعة الأولية مكررة أو غير مرتبطة",
      );
      children.set(e.parent, e);
    }
  const reversals = new Set(
    (d.entries ?? [])
      .filter((e) => e.reversed && !by(current.entries, e.id)?.reversed)
      .map((e) => e.id),
  );
  for (const e of d.entries ?? []) {
    const old = by(current.entries, e.id);
    if (!old || old.draft) continue;
    check(
      equal(
        { ...old, file: e.file, reversed: e.reversed, reason: e.reason },
        e,
      ) &&
        (!old.reversed
          ? !!e.reversed || old.reason === e.reason
          : old.reversed === e.reversed && old.reason === e.reason),
      "لا يمكن تعديل قيد مرحّل",
    );
    if (old.file !== e.file) links.push({ id: e.id, file: e.file });
    if (!old.reversed && e.reversed) {
      if (e.parent && ["in", "out"].includes(e.kind)) {
        check(reversals.has(e.parent), "اعكس الفاتورة الأصلية");
        continue;
      }
      postings.push({ kind: "reverse", reverse_id: e.id, reason: e.reason });
    }
  }
  for (const e of added.sort((a, b) => a.date.localeCompare(b.date))) {
    if (e.draft) {
      drafts.push(e);
      continue;
    }
    if (e.parent && ["in", "out"].includes(e.kind)) continue;
    check(!e.reversed || importing, "قيد معكوس غير صالح");
    const child = children.get(e.id);
    check(!!child === !!e.initial, "راجع الدفعة الأولية");
    const payload = posting(e, child);
    postings.push({
      ...payload,
      draft_id: by(current.entries, e.id)?.draft ? e.id : undefined,
    });
    if (e.reversed)
      postings.push({ kind: "reverse", reverse_id: e.id, reason: e.reason });
  }
  const files = d.files?.map((f) => {
    if (by(current.files, f.id)) return f;
    const size = sizes.get(f.hash);
    check(size && size > 0, "ارفع الملف قبل حفظه");
    return { ...f, size };
  });
  const result = {
    ...d,
    files,
    entries: undefined,
    audit: undefined,
    history: d.audit,
    importing,
    profile:
      d.profile || !current.rev
        ? { ...b.profile, tax: numeric(b.profile.tax) }
        : undefined,
    products: d.products?.map((x) => ({
      ...x,
      price: numeric(x.price),
      cost: numeric(x.cost),
      low: numeric(x.low),
    })),
    drafts,
    links,
    postings,
    balances: d.entries || importing ? balances(ledger(b)) : undefined,
    meta: {
      action: c.action,
      reason: c.reason || "",
      before,
      after: importing ? { entries: b.entries.length } : d,
    },
  };
  return { changes: JSON.parse(JSON.stringify(result)), book: b };
}
