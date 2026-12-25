import { test } from "node:test";
import assert from "node:assert/strict";
import {
  blank,
  blankLine,
  uid,
  month,
  end,
  shift,
  today,
  by,
} from "../src/model";
import {
  report,
  ledger,
  postEntry,
  dues,
  projection,
  reverse,
  validate,
} from "../src/accounting";
import { demo } from "../src/demo";
import { agenda } from "../src/reminders";
import { query } from "../src/query";
test("draft is inert and shared account not double counted", () => {
  const b = demo();
  b.accounts.push({ id: "shared", name: "مشترك", w: "", bank: true });
  postEntry(b, {
    ...blank("open", "s", "shared"),
    account: "shared",
    amount: 1000000,
  });
  const sale = b.entries.find((x) => x.kind === "sale")!;
  postEntry(b, { ...sale, id: uid(), ref: "inv2", draft: true, amount: 50 });
  const l = ledger(b);
  const read = (w: string) => report(b, l, w, month(), end());
  assert.equal(read("").current, 1960000);
  assert.equal(read("s").current, 960000);
  assert.equal(read("a").current, 0);
  assert.equal(read("").sales, 200000);
  assert.equal(l.stock.get("p")!.qty.toNumber(), 7);
});
test("installment payments allocate oldest first and projection never posts", () => {
  const b = demo(),
    invoice = postEntry(b, {
      ...blank("buy", "s", "B"),
      lines: [{ ...blankLine(), name: "أكياس", price: "100" }],
      amount: 100000,
      initial: 10000,
      account: "scash",
      contact: "v",
      installments: [
        { date: today(), amount: 30000 },
        { date: shift(end(), 1), amount: 60000 },
      ],
    });
  postEntry(b, {
    ...blank("out", "s", "payment"),
    contact: "v",
    amount: 25000,
    account: "scash",
    alloc: [{ id: invoice.id, amount: 25000 }],
  });
  const l = ledger(b),
    r = report(b, l, "", month(), end());
  assert.deepEqual(
    dues(l.debts.get(invoice.id)!).map((i) => i.amount),
    [5000, 60000],
  );
  assert.equal(projection(r, end()).base, 720000);
  assert.equal(r.current, 925000);
  assert.equal(
    agenda(b, l, "").filter((t) => t.invoice === invoice.id).length,
    1,
  );
});
test("negative inventory rejected, missing costs suppress profit, tax excluded", () => {
  const b = demo(),
    sale = b.entries.find((e) => e.kind === "sale")!;
  const next = {
    ...sale,
    ref: "INV-200",
    initial: 0,
    id: uid(),
    amount: 800000,
    lines: [{ ...sale.lines[0], price: "100", qty: "8" }],
  };
  const copy = structuredClone(b);
  postEntry(copy, next);
  assert.throws(() => ledger(copy), /الكمية/);
  postEntry(b, {
    ...blank("sale", "s", "tax"),
    tax: "16",
    amount: 116000,
    contact: "c",
    lines: [{ ...blankLine(), name: "صنف", price: "100" }],
  });
  const r = report(b, ledger(b), "", month(), end());
  assert.equal(r.sales, 300000);
  assert.equal(r.profit, null);
});
test("lock and dependent stock correction safeguards", () => {
  const b = demo(),
    buy = b.entries[1],
    payment = b.entries.find((e) => e.kind === "out" && e.contact === "v")!;
  reverse(b, payment.id, "إعادة تسجيل");
  assert.throws(() => reverse(b, buy.id, "سبب"), /اللاحقة/);
  b.profile.locked = today();
  assert.throws(
    () =>
      postEntry(b, {
        ...blank("deposit", "s", "D"),
        account: "scash",
        amount: 1,
      }),
    /مقفلة/,
  );
  assert.throws(() => reverse(b, b.entries[0].id, "تسوية"), /مقفلة/);
});
test("two allocations cannot exceed either invoice or payment", () => {
  const b = demo(),
    sale = b.entries[2],
    opening = postEntry(b, {
      ...blank("ar", "s", "initial"),
      contact: "c",
      amount: 100000,
    });
  const p = {
    ...blank("in", "s", "payment"),
    contact: "c",
    account: "scash",
    amount: 150000,
    alloc: [
      { id: sale.id, amount: 120000 },
      { id: opening.id, amount: 30000 },
    ],
  };
  postEntry(b, p);
  validate(b);
  const l = ledger(b);
  assert.equal(l.debts.get(opening.id)?.left, 70000);
  assert.equal(l.debts.get(sale.id)?.left, 0);
  assert.equal(agenda(b, l, "").filter((t) => t.invoice === sale.id).length, 0);
  by(b.entries, p.id)!.amount = 149999;
  assert.throws(() => ledger(b));
});
test("ambiguous Arabic queries require an explicit choice", () => {
  const b = demo();
  b.contacts.push({ ...b.contacts[0], id: "other", name: "مؤسسة النور" });
  const s = "كم إلنا عند شركة النور؟",
    l = ledger(b);
  assert.equal(query(b, l, "", s).choices.length, 2);
  assert.equal(query(b, l, "", s, "شركة النور").figures[0][1], 120000);
});
