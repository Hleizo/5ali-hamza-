import "fake-indexeddb/auto";
import { test } from "node:test";
import assert from "node:assert/strict";
import { demo } from "../src/demo";
import {
  end,
  month,
  fils,
  format,
  blank,
  by,
  today,
  shift,
  uid,
} from "../src/model";
import {
  ledger,
  postEntry,
  reverse,
  report,
  projection,
  validate,
} from "../src/accounting";
import { query, examples } from "../src/query";
import { complete, agenda } from "../src/reminders";
import { repository, fingerprint } from "../src/repository";
import { extract } from "../src/parse";
const read = (b = demo(), w = "s") => report(b, ledger(b), w, month(), end());
test("Sahab journal, carrying cost, balances and projection", () => {
  const b = demo(),
    l = ledger(b),
    r = read(b);
  validate(b);
  assert.deepEqual(
    [r.current, r.ar, r.ap, projection(r, end()).result, r.net, r.profit],
    [960000, 120000, 200000, 760000, -40000, 90000],
  );
  assert.equal(r.payments, 100000);
  assert.equal(l.stock.get("p")!.qty.toNumber(), 7);
  assert.equal(l.stock.get("p")!.worth, 210000);
  assert.deepEqual(
    r.flows.map((x) => x.amount),
    [80000, -100000, -20000],
  );
  for (const e of l.events)
    assert.equal(
      l.journal.filter((j) => j.e === e).reduce((a, j) => a + j.amount, 0),
      0,
    );
});
test("atomic correction preserves original, blocks duplicate, rounds half up", () => {
  const b = demo(),
    e = b.entries.find((x) => x.kind === "expense")!;
  const replacement = postEntry(
    b,
    { ...e, amount: 25000, initial: 25000 },
    e.id,
    "تصحيح",
  );
  assert.ok(e.reversed);
  assert.equal(e.amount, 20000);
  assert.deepEqual([read(b).current, read(b).profit], [955000, 85000]);
  assert.throws(() => postEntry(b, replacement));
  assert.equal(fils("٠٫١٢٥"), 125);
  assert.equal(fils("0.0005"), 1);
  assert.equal(format(-1234567890), "−1,234,567.890");
  postEntry(b, {
    ...blank("withdraw", "s", "W1"),
    account: "scash",
    amount: 125,
  });
  assert.equal(read(b).current, 954875);
});
test("warehouse isolation, transfers, boundary and reversal checks", () => {
  const b = demo();
  assert.equal(b.products[0].sku, b.products[1].sku);
  assert.notEqual(b.products[0].price, b.products[1].price);
  assert.equal(read(b, "a").entries.length, 0);
  assert.equal(read(b, "a").ar, 0);
  postEntry(b, {
    ...blank("transfer", "s", "TR"),
    account: "scash",
    dest: "acash",
    amount: 55000,
  });
  assert.equal(read(b, "a").current, 55000);
  assert.equal(read(b, "").current, 960000);
  assert.equal(read(b, "").net, -40000);
  assert.throws(() => reverse(b, b.entries[1].id, "سبب"));
  const move = {
    ...blank("move", "s", "M"),
    dest: "q",
    lines: [{ ...b.entries[1].lines[0], qty: "2", price: "0" }],
  };
  const bad = structuredClone(b);
  postEntry(bad, move);
  assert.throws(() => ledger(bad));
  b.products.push({ ...b.products[0], w: "a", sku: "002", id: "new" });
  postEntry(b, { ...move, dest: "new" });
  const l = ledger(b);
  assert.equal(l.stock.get("p")!.worth, 150000);
  assert.equal(l.stock.get("new")!.worth, 60000);
  assert.equal(ledger(b, shift(today(), -1)).events.length, 0);
  assert.equal(
    report(b, l, "", shift(today(), 1), shift(today(), 2)).starting,
    960000,
  );
});
test("returns, allocations, settling a reminder, no repeat effects", () => {
  const b = demo(),
    task = b.tasks[0],
    invoice = by(b.entries, task.invoice)!;
  complete(b, task);
  assert.equal(read(b).current, 960000);
  const receipt = {
    ...blank("in", "s", "RC-test"),
    contact: "c",
    account: "scash",
    amount: 50000,
    alloc: [{ id: invoice.id, amount: 50000 }],
  };
  postEntry(b, receipt);
  assert.deepEqual([read(b).current, read(b).ar], [1010000, 70000]);
  assert.throws(() => postEntry(b, receipt));
  const bad = structuredClone(b);
  postEntry(bad, {
    ...receipt,
    id: uid(),
    ref: "RC2",
    amount: 70001,
    alloc: [{ id: invoice.id, amount: 70001 }],
  });
  assert.throws(() => ledger(bad));
  postEntry(b, {
    ...blank("returnSale", "s", "RET"),
    contact: "c",
    parent: invoice.id,
    amount: 66667,
    lines: [{ ...invoice.lines[0], qty: "1" }],
  });
  assert.equal(ledger(b).stock.get("p")!.qty.toNumber(), 8);
  assert.equal(read(b).ar, 3333);
  postEntry(b, {
    ...receipt,
    id: uid(),
    ref: "RC3",
    amount: 3333,
    alloc: [{ id: invoice.id, amount: 3333 }],
  });
  assert.ok(!agenda(b, ledger(b), "").some((t) => t.invoice === invoice.id));
});
test("seven supported Arabic questions", () => {
  const b = demo(),
    l = ledger(b),
    answers = examples.map((q) => query(b, l, "", q));
  assert.deepEqual(
    answers.slice(0, 5).map((r) => r.figures[0]?.[1]),
    [960000, 120000, 0, 20000, 760000],
  );
  assert.equal(answers[5].tasks.length, 1);
  assert.equal(answers[6].entries.length, 2);
  assert.equal(
    query(b, l, "", "كم ضايل علينا لشركة الأفق؟").figures[0][1],
    200000,
  );
});
test("IndexedDB transaction revision, retry and blob backup", async () => {
  const repo = repository(false),
    b = demo(),
    blob = new Blob(["sample"], { type: "application/pdf" });
  b.files.push({
    id: "sample",
    type: blob.type,
    name: "sample.pdf",
    hash: await fingerprint(blob),
    text: "sample",
  });
  const saved = await repo.save(
    b,
    { action: "تجربة", key: "same" },
    new Map([["sample", blob]]),
  );
  assert.equal((await repo.save(b, { action: "تجربة", key: "same" })).rev, 1);
  await assert.rejects(repo.save(b, { action: "تجربة أخرى" }));
  const file = new File([await repo.backup(saved)], "backup.json");
  const preview = await repo.preview(file);
  assert.deepEqual(preview.book, saved);
  assert.equal(preview.files.size, 1);
  assert.equal(await preview.files.get("sample")!.text(), "sample");
  await assert.rejects(repository(true).preview(file));
});
test("invoice text parsing", () => {
  const x = extract(
    "شركة النور\nInvoice #X-123\n2026-03-12\nBoxes 3 x 12\nTotal 36.000",
  );
  assert.equal(x.ref, "X-123");
  assert.equal(x.total, "36.000");
  assert.equal(x.lines[0].qty, "3");
});
