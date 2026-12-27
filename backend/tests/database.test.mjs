import { installFixture } from "./fixture.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID as uuid } from "node:crypto";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

test("migration, posting, reversals and access control in isolated PostgreSQL", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  const exec = async (sql) => {
    try {
      await db.exec(sql);
    } catch (e) {
      throw Error(
        [
          e.message,
          e.detail,
          e.where,
          e.position && sql.slice(e.position - 65, +e.position + 65),
        ].join(" "),
      );
    }
  };
  await installFixture(exec);
  const owner = uuid(),
    other = uuid(),
    w = uuid(),
    account = uuid(),
    product = uuid(),
    contact = uuid();
  await exec(
    `insert into auth.users values ('${owner}'),('${other}');insert into daftari_private.owner_registry(owner_id) values ('${owner}'); `,
  );
  await exec(
    readFileSync(
      new URL("../database/verify_access_and_posting.sql", import.meta.url),
      "utf8",
    ),
  );
  await exec(`set role authenticated; set request.jwt.claim.sub='${owner}';
 insert into public.company_profile(owner_name,name) values ('Test','Test');
 insert into warehouses(id,name,activity) values ('${w}','Test','Trade');
 insert into contacts(id,name) values ('${contact}','Customer');
 insert into accounts(id,name,warehouse_id) values ('${account}','Cash','${w}');
 insert into products(id,warehouse_id,name,unit) values ('${product}','${w}','Goods','pc');`);
  const post = async (p, key = uuid()) => {
    try {
      return (
        await db.query("select public.post_entry($1,$2::jsonb) as id", [
          key,
          JSON.stringify({ w, date: "2025-01-01", ...p }),
        ])
      ).rows[0].id;
    } catch (e) {
      throw Error([e.message, e.detail, e.where].join(" "));
    }
  };
  const scalar = async (sql) =>
    Number(Object.values((await db.query(sql)).rows[0])[0]);
  const cash = () =>
    scalar(
      `select balance from account_balances where account_id='${account}'`,
    );
  const line = (qty, price) => [
    { product, name: "Goods", unit: "pc", qty, price },
  ];
  await post({ kind: "open", account, amount: 1000 });
  const buy = await post({
    kind: "buy",
    amount: 300,
    contact,
    lines: line(10, 30),
  });
  const sale = await post({
    kind: "sale",
    amount: 200,
    contact,
    account,
    initial: 80,
    lines: line(3, 66.666667),
    installments: [
      { date: "2025-02-01", amount: 60 },
      { date: "2025-03-01", amount: 60 },
    ],
  });
  const expense = await post({
    kind: "expense",
    amount: 20,
    initial: 20,
    account,
    category: "Fuel",
  });
  const payment = {
    kind: "out",
    account,
    contact,
    amount: 100,
    alloc: [{ id: buy, amount: 100 }],
  };
  const key = uuid(),
    id = await post(payment, key);
  assert.equal(await post(payment, key), id);
  await assert.rejects(post({ ...payment, amount: 101 }, key), /reused/);
  await assert.rejects(
    post({
      ...payment,
      amount: 10,
      alloc: [{ id: buy, amount: 10 }],
      draft_id: uuid(),
    }),
    /Draft already posted/,
  );
  assert.equal(await cash(), 960);
  for (const [id, due] of [
    [sale, 120],
    [buy, 200],
  ])
    assert.equal(
      await scalar(`select outstanding from open_balances where id='${id}'`),
      due,
    );
  assert.equal(await scalar("select quantity from inventory_balances"), 7);
  assert.equal(await scalar("select worth from inventory_balances"), 210);
  const count = await scalar("select count(*) from entries");
  await assert.rejects(
    post({ ...payment, amount: 201, alloc: [{ id: buy, amount: 201 }] }),
    /allocation/,
  );
  assert.equal(await scalar("select count(*) from entries"), count);
  await post({ kind: "reverse", reverse_id: expense, reason: "Correction" });
  assert.equal(await cash(), 980);
  await assert.rejects(
    post({ kind: "sale", contact, amount: 80, lines: line(8, 10) }),
    /Insufficient quantity/,
  );
  await assert.rejects(
    post({ kind: "deposit", account, amount: "1.0001" }),
    /exact JOD/,
  );
  await post({
    kind: "returnSale",
    parent: sale,
    contact,
    amount: "66.667",
    lines: line(1, 66.666667),
  });
  assert.equal(
    await scalar(
      `select sum(outstanding) from due_schedule where id='${sale}'`,
    ),
    53.333,
  );
  await post({
    kind: "returnBuy",
    parent: buy,
    contact,
    amount: 30,
    lines: line(1, 30),
  });
  const w2 = uuid(),
    dest = uuid(),
    bank = uuid();
  await exec(`insert into warehouses(id,name,activity) values ('${w2}','Branch','Trade');
 insert into products(id,warehouse_id,name,unit) values ('${dest}','${w2}','Goods','pc');
 insert into accounts(id,name,bank) values ('${bank}','Bank',true)`);
  await assert.rejects(
    post({ w: w2, kind: "transfer", account, dest: bank, amount: "0.001" }),
    /Wrong account scope/,
  );
  await assert.rejects(
    post({ ...payment, w: w2, account: bank }),
    /allocation/,
  );
  await assert.rejects(
    post({ w: w2, kind: "sale", contact, amount: 10, lines: line(1, 10) }),
    /foreign key/,
  );
  await post({ kind: "transfer", account, dest: bank, amount: "0.001" });
  assert.equal(await cash(), 979.999);
  await post({ kind: "move", dest, amount: 30, lines: line(1, 30) });
  assert.equal(
    await scalar(
      `select worth from inventory_balances where product_id='${dest}'`,
    ),
    30,
  );
  assert.equal(await scalar("select sum(worth) from inventory_balances"), 210);
  await post({
    kind: "sale",
    contact,
    amount: "10.440",
    tax: 16,
    discount: 1,
    lines: line(1, 10),
  });
  assert.equal(await scalar("select sum(tax_amount) from entries"), 1.44);
  await exec("update company_profile set locked_through='2025-01-01'");
  await assert.rejects(
    post({ kind: "deposit", account, amount: 100 }),
    /Closed/,
  );
  assert.equal(
    await scalar(
      "select count(*) from (select entry_id from journal_lines group by entry_id having sum(amount)<>0) x",
    ),
    0,
  );
  await assert.rejects(exec("delete from journal_lines"), /permission/);
  await exec(
    `insert into storage.objects values('daftari-private','${owner}/test'); set request.jwt.claim.sub='${other}'`,
  );
  assert.equal(await scalar("select count(*) from entries"), 0);
  assert.equal(await scalar("select count(*) from open_balances"), 0);
  await assert.rejects(
    exec("select * from daftari_private.owner_registry"),
    /permission/,
  );
  assert.equal(await scalar("select count(*) from storage.objects"), 0);
  await assert.rejects(post(payment), /Owner required/);
  await assert.rejects(
    exec("insert into contacts(name) values ('X')"),
    /security/,
  );
  await exec("set role anon");
  assert.equal(await scalar("select count(*) from storage.objects"), 0);
  await assert.rejects(exec("select * from entries"), /permission/);
});
