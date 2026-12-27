import test from "node:test";
import assert from "node:assert/strict";
import { sandbox } from "./sandbox.mjs";
import {
  newWarehouse,
  uid,
  blank,
  newCompany,
  blankLine,
} from "../dist/domain/model.js";
import { newTask } from "../dist/domain/reminders.js";

test("owner HTTP contract, refresh, logout, concurrent revisions, reports and financial posting", async (t) => {
  const origin = "http://localhost:3000",
    server = await sandbox(origin);
  t.after(() => server.close());
  let cookie = "";
  async function request(path, body, status = 200) {
    const r = await fetch(server.url + path, {
      headers: { origin, cookie, "Content-Type": "application/json" },
      method: body ? "POST" : "GET",
      body: body ? JSON.stringify(body) : undefined,
    });
    assert.equal(r.status, status, path);
    const set = r.headers.getSetCookie();
    if (set.length) {
      assert(set.every((s) => s.includes("HttpOnly")));
      cookie = set.map((s) => s.split(";")[0]).join("; ");
    }
    if (status === 200) return r.json();
  }
  assert.deepEqual(await request("/auth/status"), { hasSession: false });
  await request("/api/book", null, 401);
  await request(
    "/auth/login",
    { email: "other@example.org", password: "fixture" },
    403,
  );
  await request(
    "/auth/login",
    { email: "owner@example.org", password: "bad" },
    401,
  );
  const login = await request("/auth/login", {
    email: "owner@example.org",
    password: "fixture",
  });
  assert.deepEqual(login, { authenticated: true });
  cookie = cookie.split("; ").find((x) => x.includes("refresh"));
  await request("/auth/refresh", {});
  assert.deepEqual(await request("/auth/status"), { hasSession: true });
  await request("/api/session");
  let state = await request("/api/book");
  const w = uid(),
    contact = uid(),
    account = uid();
  const setup = {
    key: uid(),
    rev: 0,
    action: "setup",
    patch: {
      profile: state.book.profile,
      warehouses: [
        { ...newWarehouse(), id: w, name: "Main", activity: "Trade" },
      ],
      accounts: [{ name: "A", id: account, w, bank: false }],
      contacts: [{ ...newCompany(), id: contact, name: "Company" }],
    },
  };
  state = await request("/api/book", setup);
  await request("/api/book", { ...setup, key: uid() }, 409);
  const commit = async (endpoint, data) => {
    const body = { data, key: uid(), rev: state.book.rev };
    state = await request("/api/" + endpoint, body);
    const retry = await request("/api/" + endpoint, body);
    assert.deepEqual(retry, state);
    await request("/api/" + endpoint, { ...body, action: "changed" }, 409);
  };
  const invoice = (kind, amount, initial) => ({
    ...blank(kind, w, uid()),
    account,
    contact,
    amount,
    initial,
    lines: [
      {
        ...blankLine(),
        name: "Service",
        service: true,
        price: (amount / 1000).toFixed(3),
      },
    ],
  });
  await commit("sales", invoice("sale", 100000, 100000));
  await commit("purchases", invoice("buy", 20000, 20000));
  const debt = invoice("sale", 60000, 0);
  await commit("sales", debt);
  const supplier = invoice("buy", 50000, 0);
  await commit("purchases", supplier);
  await commit("receipts", {
    ...blank("in", w, uid()),
    contact,
    account,
    amount: 25001,
    alloc: [{ id: debt.id, amount: 25001 }],
  });
  await commit("payments", {
    ...blank("out", w, uid()),
    contact,
    account,
    amount: 11000,
    alloc: [{ id: supplier.id, amount: 11000 }],
  });
  await commit("expenses", {
    ...blank("expense", w, uid()),
    account,
    category: "Fuel",
    amount: 4000,
    initial: 4000,
  });
  const bank = uid();
  await commit("accounts", { name: "Bank", bank: true, id: bank, w });
  await commit("transfers", {
    ...blank("transfer", w, uid()),
    account,
    dest: bank,
    amount: 10000,
  });
  const stats = await request("/api/dashboard");
  assert.equal(stats.ar, 34999);
  assert.equal(stats.ap, 39000);
  assert.equal(stats.current, 90001);
  assert.equal(stats.incoming, 125001);
  assert.equal(stats.outgoing, 35000);
  assert.equal((await request("/api/banks")).items[0].balance, 10000);
  assert.equal((await request("/api/receivables")).items[0].left, 34999);
  assert.equal((await request("/api/payables")).items[0].left, 39000);
  await commit("tasks", { ...newTask(), title: "Appointment", w });
  assert.equal((await request("/api/appointments")).total, 1);
  await commit("admin", { ...state.book.profile, title: "Changed" });
  assert.equal((await request("/api/owner")).title, "Changed");
  await request("/api/book?since=" + state.book.rev, null, 204);
  assert.equal((await request("/api/audit?limit=1")).items.length, 1);
  await request("/auth/logout", {}, 204);
  await request("/api/book", null, 401);
});
