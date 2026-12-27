import { Decimal } from "decimal.js";
import {
  Book,
  Entry,
  Line,
  by,
  dec,
  round,
  sum,
  today,
  format,
  scope,
  uid,
  number,
  blank,
} from "./model";
export function check(ok: unknown, msg: string): asserts ok {
  if (!ok) throw Error(msg);
}
export const itemTotal = (l: Line) =>
  round(dec(l.qty).mul(dec(l.price)).mul(1000));
export function totals(e: Entry) {
  const gross = sum(e.lines, itemTotal),
    net = gross - e.discount,
    tax = round(dec(e.tax).mul(net).div(100));
  return { gross, net, tax, total: net + tax };
}
export const posted = (b: Book) =>
  b.entries.filter((e) => !e.reversed && !e.draft);
export const bill = (e: Entry) =>
  ["sale", "buy", "expense", "ar", "ap"].includes(e.kind);
export const customer = (e: Entry) => ["sale", "ar"].includes(e.kind);
export const isReturn = (e: Entry) => e.kind.startsWith("return");
export const isInvoice = (e: Entry) =>
  isReturn(e) || ["sale", "buy"].includes(e.kind);
export type Stock = { qty: Decimal; worth: number };
export type Debt = { e: Entry; left: number; paid: number; returned: number };
export const dues = (d: Debt) => {
  let paid = d.paid + d.returned - (d.e.installments.length ? d.e.initial : 0);
  return (
    d.e.installments.length
      ? d.e.installments
      : [{ date: d.e.due, amount: d.e.amount }]
  )
    .map((i) => {
      const amount = Math.max(0, i.amount - paid);
      paid = Math.max(0, paid - i.amount);
      return { ...i, amount };
    })
    .filter((i) => i.amount);
};
export const due = (d: Debt) => dues(d)[0]?.date || "";
export const state = (d: Debt) =>
  !d.left
    ? "مدفوع"
    : (d.paid ? "مدفوع جزئياً" : "غير مدفوع") +
      (due(d) && due(d) < today() ? " · متأخر" : "");
export const zero = () => ({ qty: dec(0), worth: 0 });
type Journal = { e: Entry; code: string; amount: number };
export function ledger(b: Book, until = today()) {
  const journal: Journal[] = [],
    debts = new Map<string, Debt>(),
    stock = new Map<string, Stock>(),
    missing: Entry[] = [],
    movements: { e: Entry; id: string; qty: string; amount: number }[] = [],
    cash = new Map<string, number>();
  const products = new Map(b.products.map((p) => [p.id, p])),
    accounts = new Map(b.accounts.map((a) => [a.id, a])),
    contacts = new Set(b.contacts.map((c) => c.id)),
    warehouses = new Set(b.warehouses.map((w) => w.id));
  const events = posted(b)
    .filter((e) => e.date <= until)
    .sort((a, c) => a.date.localeCompare(c.date));
  for (const e of events) {
    check(
      !e.due || e.due >= e.date || ["ar", "ap"].includes(e.kind),
      "تاريخ الاستحقاق يسبق الفاتورة",
    );
    check(
      e.initial >= 0 && e.initial <= Math.max(e.amount, 0),
      "راجع الدفعة الأولية",
    );
    const k = e.kind,
      a = e.amount,
      ret = isReturn(e),
      sale = k === "sale" || k === "returnSale",
      sign = ret ? -1 : 1;
    check(
      warehouses.has(e.w) && (!e.contact || contacts.has(e.contact)),
      "اختر المستودع والجهة",
    );
    check(
      Number.isSafeInteger(a) &&
        (a > 0 || ["open", "stock", "count", "move"].includes(k)),
      "تحقق من المبلغ",
    );
    let balance = 0;
    function post(code: string, amount: number) {
      check(Number.isSafeInteger(amount), "تحقق من قيمة القيد");
      balance += amount;
      if (amount) journal.push({ e, code, amount });
    }
    function money(id: string, amount: number) {
      const ac = accounts.get(id);
      check(
        ac && (!ac.w || ac.w === e.w || (k === "transfer" && id === e.dest)),
        "اختر حساباً صحيحاً",
      );
      cash.set(id, (cash.get(id) || 0) + amount);
      post("cash:" + id, amount);
    }
    function change(id: string, qty: Decimal, worth?: number) {
      const s = stock.get(id) || zero();
      check(
        s.qty.plus(qty).gte(0),
        "الكمية المتاحة لا تكفي · " + products.get(id)?.name + " · " + s.qty,
      );
      const amount = worth ?? round(qty.mul(s.worth).div(s.qty));
      check(s.worth + amount >= 0, "قيمة المخزون غير كافية");
      stock.set(id, { qty: s.qty.plus(qty), worth: s.worth + amount });
      movements.push({ e, id, qty: qty.toFixed(), amount });
      post("inventory:" + id, amount);
      return amount;
    }
    if (bill(e)) {
      check(e.contact || k === "expense", "اختر الشركة");
      debts.set(e.id, { e, left: a, paid: 0, returned: 0 });
      post(customer(e) ? "ar" : "ap", customer(e) ? a : -a);
    }
    if (isInvoice(e) || k === "stock" || k === "move") {
      const { total, net, tax } = totals(e);
      check(
        e.lines.length &&
          total === a &&
          net >= 0 &&
          e.discount >= 0 &&
          dec(e.tax).gte(0),
        "تحقق من مجموع البنود والخصم والضريبة",
      );
      if (k === "move" || k === "stock")
        check(e.lines.length === 1 && e.lines[0]!.product, "اختر الصنف");
      if (ret) {
        const d = debts.get(e.parent);
        check(
          d &&
            d.e.kind === (sale ? "sale" : "buy") &&
            d.e.contact === e.contact &&
            d.e.w === e.w,
          "اختر الفاتورة الأصلية",
        );
        const offset = Math.min(d.left, a);
        d.returned += offset;
        d.left -= offset;
        post(sale ? "ar" : "ap", sale ? -offset : offset);
        if (a > offset) money(e.account, (a - offset) * (sale ? -1 : 1));
        const earlier = events
          .slice(0, events.indexOf(e))
          .filter((t) => t.parent === e.parent && isReturn(t));
        check(
          sum(earlier, (t) => t.amount) + a <= d.e.amount,
          "تجاوزت قيمة الفاتورة الأصلية",
        );
        for (const l of e.lines) {
          const count = (ls: Line[]) =>
            ls
              .filter((x) => x.product === l.product && x.name === l.name)
              .reduce((n, x) => n.add(dec(x.qty)), dec(0));
          check(
            count(earlier.flatMap((x) => x.lines).concat(e.lines)).lte(
              count(d.e.lines),
            ),
            "المرتجع أكبر من الكمية الأصلية",
          );
        }
      }
      if (sale) post("sales", -sign * net);
      post("tax", (sale ? -1 : 1) * sign * tax);
      let rest = net;
      for (const [i, l] of e.lines.entries()) {
        const q = dec(l.qty),
          part =
            i === e.lines.length - 1
              ? rest
              : Math.min(
                  rest,
                  round(
                    dec(itemTotal(l))
                      .mul(net)
                      .div(Math.max(1, net + e.discount)),
                  ),
                );
        rest -= part;
        check(
          l.name.trim() &&
            l.unit.trim() &&
            q.gt(0) &&
            dec(l.price).gte(0) &&
            dec(l.cost).gte(0),
          "تحقق من اسم الصنف والكمية والوحدة والسعر",
        );
        if (l.product) {
          const p = products.get(l.product);
          check(
            p && p.w === e.w && p.unit === l.unit,
            "الصنف أو الوحدة غير متوافقين",
          );
          if (k === "move") {
            const dest = products.get(e.dest);
            check(
              dest && dest.w !== e.w && dest.unit === p.unit,
              "اختر صنفاً متوافقاً في مستودع آخر بنفس الوحدة",
            );
            const cost = -change(p.id, q.neg());
            change(dest.id, q, cost);
          } else if (sale) {
            let cost: number | undefined;
            if (ret) {
              const originals = movements.filter(
                (m) => m.e.id === e.parent && m.id === p.id,
              );
              cost = round(
                q
                  .mul(-sum(originals, (m) => m.amount))
                  .div(originals.reduce((x, m) => x.minus(m.qty), dec(0))),
              );
            }
            post("cogs", -change(p.id, q.mul(-sign), cost));
          } else if (ret) {
            const removed = -change(p.id, q.neg());
            post("cogs", removed - part);
          } else change(p.id, q, part);
        } else if (!sale) post("goods", part * sign);
        else if (!l.service) {
          if (!l.cost) missing.push(e);
          const cost = round(q.mul(dec(l.cost)).mul(1000)) * sign;
          post("cogs", cost);
          post("goods", -cost);
        }
      }
      if (k === "stock") post("equity", -net);
    } else if (k === "expense") {
      check(e.category, "اختر التصنيف");
      post("expense", a);
    } else if (k === "ar" || k === "ap") post("equity", k === "ar" ? -a : a);
    else if (k === "in" || k === "out") {
      const incoming = k === "in";
      check(
        e.alloc.length && sum(e.alloc, (l) => l.amount) === a,
        "وزّع كامل المبلغ على الفواتير",
      );
      for (const l of e.alloc) {
        const d = debts.get(l.id);
        check(
          d &&
            d.e.w === e.w &&
            customer(d.e) === incoming &&
            d.e.contact === e.contact,
          "راجع الفاتورة وتاريخ السداد",
        );
        check(
          l.amount > 0 && l.amount <= d.left,
          "المبلغ أكبر من المتبقي على الفاتورة · الحد الأقصى " + format(d.left),
        );
        d.left -= l.amount;
        d.paid += l.amount;
      }
      money(e.account, incoming ? a : -a);
      post(incoming ? "ar" : "ap", incoming ? -a : a);
    } else if (k === "transfer") {
      check(e.dest !== e.account, "اختر حساباً آخر");
      money(e.account, -a);
      money(e.dest, a);
    } else {
      const n = k === "withdraw" ? -a : a;
      money(e.account, n);
      post(k === "count" ? "variance" : "equity", -n);
    }
    check(!balance, "القيد غير متوازن");
    if (e.installments.length)
      check(
        sum(e.installments, (x) => x.amount) === a - e.initial &&
          e.installments.every((x) => x.amount > 0 && x.date >= e.date),
        "مجموع الأقساط يجب أن يساوي المتبقي",
      );
  }
  return { events, debts, cash, stock, movements, journal, missing };
}
export type Ledger = ReturnType<typeof ledger>;
export function validate(b: Book) {
  check(
    b.profile.next > 0 && b.rev >= 0 && dec(b.profile.tax).gte(0),
    "تحقق من الترقيم والضريبة",
  );
  check(
    !b.warehouses.length || b.warehouses.some((w) => !w.archived),
    "راجع المستودعات",
  );
  for (const t of b.tasks)
    check(
      (!t.invoice || by(b.entries, t.invoice)) &&
        (!t.w || by(b.warehouses, t.w)) &&
        (!t.contact || by(b.contacts, t.contact)) &&
        t.estimate >= 0 &&
        (!t.time || /^([01]\d|2[0-3]):[0-5]\d$/.test(t.time)),
      "راجع بيانات الموعد",
    );
  for (const d of b.docs) {
    const snapshot = JSON.parse(d.snapshot);
    check(
      Array.isArray(snapshot.rows) &&
        snapshot.rows.every(
          (r: unknown) =>
            Array.isArray(r) && r.every((x) => typeof x === "string"),
        ) &&
        Array.isArray(snapshot.headers) &&
        typeof snapshot.title === "string" &&
        (!d.image || by(b.files, d.image)) &&
        (!d.logo || by(b.files, d.logo)),
      "راجع المستندات",
    );
  }
  const ids = new Set<string>(),
    refs = new Set<string>();
  for (const r of [
    ...b.entries,
    ...b.accounts,
    ...b.products,
    ...b.contacts,
    ...b.warehouses,
    ...b.tasks,
    ...b.files,
    ...b.docs,
  ]) {
    check(!ids.has(r.id), "سجل مكرر");
    ids.add(r.id);
  }
  for (const e of b.entries) {
    check(!refs.has(e.ref), "رقم المستند مكرر");
    refs.add(e.ref);
    check(!e.file || by(b.files, e.file), "المرفق مفقود");
  }
  for (const p of [b.profile, ...b.contacts])
    check(!p.logo || by(b.files, p.logo), "الشعار مفقود");
  for (const p of b.products) {
    check(
      by(b.warehouses, p.w) &&
        [p.cost, p.low, p.price].every((x) => dec(x).gte(0)),
      "راجع بيانات الصنف",
    );
  }
  for (const a of b.accounts)
    check(!a.w || by(b.warehouses, a.w), "راجع حسابات المستودع");
  ledger(b, "9999-12-31");
}
export function reverse(b: Book, id: string, reason: string) {
  const e = by(b.entries, id);
  check(e && !e.reversed && reason.trim(), "أدخل سبب التصحيح");
  check(e.date > b.profile.locked, "الفترة مقفلة");
  if (bill(e))
    for (const t of posted(b))
      if (t.parent === id && ["in", "out"].includes(t.kind))
        reverse(b, t.id, reason);
  const rest = posted(b).filter((t) => t.id !== id);
  check(
    !rest.some((t) => t.parent === id || t.alloc.some((l) => l.id === id)),
    "اعكس الدفعات والمرتجعات المرتبطة بالفاتورة أولاً",
  );
  const items = e.lines.map((l) => l.product).filter(Boolean);
  if (e.kind === "move") items.push(e.dest);
  check(
    !rest.some(
      (t) =>
        (t.date > e.date ||
          (t.date === e.date && b.entries.indexOf(t) > b.entries.indexOf(e))) &&
        (t.lines.some((l) => items.includes(l.product)) ||
          items.includes(t.dest)),
    ),
    "اعكس حركات الصنف اللاحقة أولاً",
  );
  e.reversed = new Date().toISOString();
  e.reason = reason;
}
export function postEntry(b: Book, entry: Entry, replace = "", reason = "") {
  const e = structuredClone(entry);
  if (replace) {
    const old = by(b.entries, replace);
    if (old?.draft) b.entries = b.entries.filter((t) => t.id !== replace);
    else {
      reverse(b, replace, reason);
      e.id = uid();
      e.ref = number(b, e.kind);
      e.reason = reason;
      for (const t of b.tasks) if (t.invoice === replace) t.invoice = e.id;
    }
  }
  check(
    !by(b.entries, e.id) && !b.entries.some((t) => t.ref === e.ref),
    "تم تسجيل الحركة مسبقاً",
  );
  check(
    e.draft || (e.date > b.profile.locked && e.date <= today()),
    "الفترة مقفلة أو التاريخ في المستقبل",
  );
  check(
    !e.external ||
      !b.entries.some(
        (t) =>
          !t.reversed && t.external === e.external && t.contact === e.contact,
      ),
    "رقم فاتورة الشركة مكرر",
  );
  b.entries.push(e);
  b.profile.next++;
  if (e.initial && !e.draft && bill(e)) {
    const pay = blank(
      customer(e) ? "in" : "out",
      e.w,
      number(b, customer(e) ? "in" : "out"),
    );
    b.entries.push({
      ...pay,
      contact: e.contact,
      date: e.date,
      amount: e.initial,
      account: e.account,
      method: e.method,
      parent: e.id,
      alloc: [{ id: e.id, amount: e.initial }],
    });
    b.profile.next++;
  }
  return e;
}
export const inRange = (from: string, to: string) => (e: Entry) =>
  e.date >= from && e.date <= to;
export function report(
  b: Book,
  l: Ledger,
  w: string,
  from: string,
  to: string,
  account = "",
  category = "",
) {
  const categorized = (e: Entry) =>
    !category ||
    category === e.category ||
    e.alloc.some((a) => l.debts.get(a.id)?.e.category === category);
  const within = inRange(from, to),
    filter = (e: Entry) => scope(w)(e) && within(e) && categorized(e);
  const entries = l.events.filter(filter);
  const lines = l.journal.filter((j) => filter(j.e));
  const money = l.journal.filter(
    (j) =>
      j.code.startsWith("cash:") &&
      (account
        ? j.code === "cash:" + account
        : !w || by(b.accounts, j.code.slice(5))?.w === w) &&
      categorized(j.e),
  );
  const flows = money.filter(
    (j) =>
      within(j.e) &&
      j.e.kind !== "open" &&
      (j.e.kind !== "transfer" ||
        account ||
        (w && by(b.accounts, j.e.dest)?.w !== by(b.accounts, j.e.account)?.w)),
  );
  const starting = sum(
    money.filter(
      (j) => j.e.date < from || (j.e.kind === "open" && within(j.e)),
    ),
    (j) => j.amount,
  );
  const current = sum(money, (j) => j.amount),
    net = sum(flows, (j) => j.amount);
  const debts = [...l.debts.values()].filter(
    (d) => scope(w)(d.e) && d.left > 0,
  );
  const total = (code: string) =>
    sum(
      lines.filter((j) => j.code === code),
      (j) => j.amount,
    );
  const sales = -total("sales"),
    expenses = total("expense"),
    cost = total("cogs"),
    missing = l.missing.filter(filter);
  const grouped = new Map<string, number>();
  for (const e of entries)
    if (e.kind === "expense")
      grouped.set(e.category, (grouped.get(e.category) || 0) + e.amount);
  const categories = Array.from(grouped, ([name, amount]) => ({
    name,
    amount,
  })).sort((a, c) => c.amount - a.amount);
  return {
    entries,
    flows,
    current,
    starting,
    net,
    closing: starting + net,
    incoming: sum(
      flows.filter((j) => j.amount > 0),
      (j) => j.amount,
    ),
    outgoing: -sum(
      flows.filter((j) => j.amount < 0),
      (j) => j.amount,
    ),
    debts,
    ar: sum(
      debts.filter((d) => customer(d.e)),
      (d) => d.left,
    ),
    ap: sum(
      debts.filter((d) => !customer(d.e)),
      (d) => d.left,
    ),
    sales,
    expenses,
    cost,
    missing,
    categories,
    profit: missing.length ? null : sales - expenses - cost,
    purchases: sum(entries, (e) =>
      e.kind === "buy" ? e.amount : e.kind === "returnBuy" ? -e.amount : 0,
    ),
    receipts: sum(entries, (e) => (e.kind === "in" ? e.amount : 0)),
    payments: sum(entries, (e) =>
      e.kind === "out"
        ? sum(e.alloc, (line) =>
            l.debts.get(line.id)?.e.kind === "expense" ? 0 : line.amount,
          )
        : 0,
    ),
  };
}
export type Report = ReturnType<typeof report>;
export function projection(
  r: Report,
  to: string,
  selected: string[] = [],
  extra = 0,
) {
  const list = r.debts.flatMap((d) => dues(d).map((i) => ({ ...i, e: d.e })));
  const obligations = list.filter(
      (i) => !customer(i.e) && i.date && i.date <= to,
    ),
    unknown = list.filter((i) => !i.date),
    optional = list.filter((i) => customer(i.e) && i.date && i.date <= to);
  const base = r.current - sum(obligations, (i) => i.amount) - extra;
  return {
    obligations,
    unknown,
    optional,
    base,
    result:
      base +
      sum(
        optional.filter((i) => selected.includes(i.e.id + i.date)),
        (i) => i.amount,
      ),
  };
}
