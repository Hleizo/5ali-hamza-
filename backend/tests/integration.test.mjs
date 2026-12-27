import test from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { installFixture } from "./fixture.mjs";
import { unpack, command, prepare } from "../dist/services/book.js";
import {
  blank,
  newWarehouse,
  uid,
  newCompany,
  blankLine,
} from "../dist/domain/model.js";
import { postEntry, reverse } from "../dist/domain/accounting.js";
import { newTask } from "../dist/domain/reminders.js";
test("repository RPC: setup, competing devices, manager, invoices, storage links, reversals", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  const owner = uid(),
    w = uid(),
    account = uid(),
    contact = uid(),
    product = uid(),
    file = uid();
  await installFixture((s) => db.exec(s));
  await db.exec(
    `insert into auth.users values ('${owner}'); insert into daftari_private.owner_registry(owner_id) values ('${owner}');set role authenticated;set request.jwt.claim.sub='${owner}';`,
  );
  async function rpc(sql, args = []) {
    try {
      return (await db.query(sql, args)).rows[0].v;
    } catch (e) {
      throw Error(e.message + " " + e.where);
    }
  }
  const read = async () =>
    unpack(await rpc("select public.read_book() v")).book;
  let b = await read();
  const send = (rev, key, p) =>
    rpc("select public.commit_book($1,$2,$3) v", [rev, key, p]);
  const write = async (patch) => {
    const { changes } = prepare(
      b,
      command.parse({ rev: b.rev, key: uid(), patch, action: "test" }),
      new Map([["a".repeat(64), 15]]),
    );
    const key = uid(),
      rev = await send(b.rev, key, changes);
    assert.equal(await send(b.rev, key, changes), rev);
    await assert.rejects(send(b.rev, uid(), changes), /Stale revision/);
    b = await read();
    assert.equal(rev, b.rev);
  };
  await write({
    profile: { ...b.profile, owner: "Owner", logo: file },
    files: [
      {
        id: file,
        name: "file",
        type: "image/png",
        hash: "a".repeat(64),
        text: "",
      },
    ],
    warehouses: [{ ...newWarehouse(), id: w, name: "X", activity: "trade" }],
    accounts: [{ id: account, w, name: "Cash", bank: false }],
    contacts: [{ ...newCompany(), name: "buyer", id: contact }],
    products: [
      {
        id: product,
        w,
        unit: "pc",
        name: "Item",
        price: "1.15",
        cost: "",
        low: "",
        sku: "",
        attrs: "",
      },
    ],
  });
  const entry = (kind, qty, price, initial = 0) => ({
    ...blank(kind, w, uid()),
    amount: qty * price * 1000,
    initial,
    account,
    contact,
    lines: [
      {
        ...blankLine(),
        product,
        name: "Item",
        unit: "pc",
        qty: String(qty),
        price: String(price),
      },
    ],
  });
  const copy = structuredClone(b);
  postEntry(copy, entry("buy", 10, 10, 100000));
  const sale = postEntry(copy, entry("sale", 3, 20, 10001));
  const receipt = copy.entries.at(-1);
  await write({
    profile: copy.profile,
    entries: copy.entries,
    tasks: [{ ...newTask(), title: "Task", w, invoice: sale.id }],
    seen: ["alert"],
  });
  assert.equal(b.entries.at(-1).id, receipt.id);
  assert.equal(b.tasks[0].invoice, sale.id);
  await write({
    docs: [
      {
        id: uid(),
        w,
        entry: receipt.id,
        kind: "receipt",
        title: "Receipt",
        recipient: contact,
        brand: "",
        logo: file,
        image: "",
        language: "ar",
        description: "",
        rows: [],
        sections: "",
        footer: "",
        notes: "",
        product: "",
        from: "",
        to: "",
        version: 1,
        created: sale.date,
        snapshot: JSON.stringify({ title: "demo", rows: [], headers: [] }),
      },
    ],
    tasks: [{ ...b.tasks[0], done: true }],
  });
  assert.equal(b.docs[0].entry, receipt.id);
  const corrected = structuredClone(b);
  reverse(corrected, sale.id, "fix");
  await write({ entries: corrected.entries.filter((e) => e.reversed) });
  assert.equal(b.entries.filter((e) => e.reversed).length, 2);
  assert.equal(b.audit.length, 4);
  await db.exec(`set request.jwt.claim.sub='${uid()}'`);
  await assert.rejects(read(), /insufficient_privilege|insufficient privilege/);
  await assert.rejects(
    send(0, uid(), {}),
    /insufficient_privilege|insufficient privilege/,
  );
});
