import { Decimal } from "decimal.js";
import { api } from "./api";
import { schema, Book, uid, by } from "./model";
import { type Ledger, validate, check } from "./accounting";
import { Local, Change, validFile, fingerprint } from "./repository";
type Wire = {
  book: Book;
  ledger: {
    events: string[];
    missing: string[];
    journal: [string, string, number][];
    movements: [string, string, string, number][];
    cash: Record<string, number>;
    stock: Record<string, [string, number]>;
    debts: Record<string, [number, number, number]>;
  };
};
const ledgers = new WeakMap<Book, Ledger>();
export const authoritative = (b: Book) => ledgers.get(b);
function decode({ book, ledger: l }: Wire) {
  const b = schema.parse(book),
    index = new Map(b.entries.map((e) => [e.id, e]));
  const find = (id: string) => index.get(id)!;
  ledgers.set(b, {
    events: l.events.map(find),
    missing: l.missing.map(find),
    journal: l.journal.map(([id, code, amount]) => ({
      e: find(id),
      code,
      amount,
    })),
    movements: l.movements.map(([entry, id, qty, amount]) => ({
      e: find(entry),
      id,
      qty,
      amount,
    })),
    cash: new Map(Object.entries(l.cash)),
    debts: new Map(
      Object.entries(l.debts).map(([id, [left, paid, returned]]) => [
        id,
        { e: find(id), left, paid, returned },
      ]),
    ),
    stock: new Map(
      Object.entries(l.stock).map(([id, [qty, worth]]) => [
        id,
        { qty: new Decimal(qty), worth },
      ]),
    ),
  });
  return b;
}
export const lists = [
  "warehouses",
  "accounts",
  "contacts",
  "products",
  "tasks",
  "entries",
  "files",
  "docs",
] as const;
export function delta(old: Book, b: Book, restore: boolean) {
  const patch: Record<string, unknown> = {};
  if (
    restore ||
    !old.rev ||
    JSON.stringify(b.profile) !== JSON.stringify(old.profile)
  )
    patch.profile = b.profile;
  for (const name of lists) {
    const prior = new Map(old[name].map((x) => [x.id, JSON.stringify(x)]));
    const updates = b[name].filter(
      (x) => JSON.stringify(x) !== prior.get(x.id),
    );
    if (updates.length) patch[name] = updates;
  }
  const seen = new Set(old.seen);
  patch.seen = b.seen.filter((k) => !seen.has(k));
  patch.retire = old.tasks.filter((x) => !by(b.tasks, x.id)).map((x) => x.id);
  if (restore) patch.audit = b.audit;
  return patch;
}
export class Remote extends Local {
  current?: Book;
  private downloads = new Map<string, Promise<Blob>>();
  constructor() {
    super(false);
  }
  accept(book: Book) {
    this.current = book;
    return book;
  }
  override async load() {
    return this.accept(decode(await api.json<Wire>("/api/book")));
  }
  async poll(rev: number) {
    const result = await api.json<Wire | undefined>("/api/book?since=" + rev);
    if (result && result.book.rev > rev) return decode(result);
  }
  override async backup(b: Book) {
    const recent = schema.parse(await api.json<Book>("/api/backup"));
    check(recent.rev === b.rev, "تغيّر الدفتر. انتظر التحديث قبل التنزيل.");
    return super.backup(recent);
  }
  override async file(id: string) {
    const item = this.current && by(this.current.files, id);
    check(item, "المرفق غير متوفر");
    let result = this.downloads.get(item.hash);
    if (!result) {
      result = api
        .download(item.hash)
        .finally(() => this.downloads.delete(item.hash));
      this.downloads.set(item.hash, result);
    }
    return result;
  }
  override async save(
    data: Book,
    c: Change,
    files = new Map<string, Blob>(),
    restore = false,
  ) {
    const old = this.current;
    check(old && old.rev === data.rev, "تغيّر الدفتر. راجع أحدث البيانات أولاً.");
    check(
      !restore || old.rev === 0,
      "الاستعادة متاحة لدفتر فارغ فقط لحماية سجلاتك.",
    );
    const b = schema.parse(data);
    validate(b);
    const patch = delta(old, b, restore);
    for (const [id, file] of files) {
      const entry = by(b.files, id);
      validFile(file);
      check(entry && entry.hash === (await fingerprint(file)), "ملف غير مطابق");
      await api.upload(entry.hash, file);
    }
    const result = await api.json<Wire>("/api/book", {
      rev: b.rev,
      key: c.key || uid(),
      action: c.action,
      reason: c.reason,
      importing: restore,
      patch,
    });
    return this.accept(decode(result));
  }
}
