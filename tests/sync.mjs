import { chromium } from "playwright";
import assert from "node:assert/strict";
import { signIn } from "./browser-api.mjs";
import {
  empty,
  newWarehouse,
  uid,
  blank,
} from "../backend/dist/domain/model.js";

const url = "http://127.0.0.1:4173";
const browser = await chromium.launch();
let server;
try {
  const first = await browser.newPage({ serviceWorkers: "block" });
  const other = await browser.newPage({ serviceWorkers: "block" });
  first.setDefaultTimeout(12000);
  other.setDefaultTimeout(12000);
  server = await signIn(first, url);
  await signIn(other, url, server);
  await first.context().clearCookies({ name: "daftari_access" });
  await first.reload();
  await first.locator('[name="اسم المالك"]').waitFor();
  assert(
    (await first.context().cookies()).some(
      (c) => c.name === "daftari_access" && c.httpOnly,
    ),
  );
  const local = empty(),
    w = uid(),
    account = uid();
  local.warehouses.push({
    ...newWarehouse(),
    id: w,
    name: "Test",
    activity: "Trade",
  });
  local.accounts.push({ id: account, w, bank: false, name: "Cash" });
  local.entries.push({ ...blank("open", w, "J-1"), account, amount: 17321 });
  await first.evaluate(
    async (book) =>
      new Promise((resolve, reject) => {
        const r = indexedDB.open("daftari-owner", 1);
        r.onupgradeneeded = () => {
          r.result.createObjectStore("files");
          r.result.createObjectStore("book");
        };
        r.onsuccess = () => {
          const tx = r.result.transaction("book", "readwrite");
          tx.objectStore("book").put(book, 1);
          tx.oncomplete = () => {
            r.result.close();
            resolve();
          };
          tx.onerror = reject;
        };
      }),
    local,
  );
  let posts = 0;
  first.on("request", (req) => {
    if (req.url().includes("/api/") && req.method() !== "GET") posts++;
  });
  await first.getByText("استعادة نسخة احتياطية", { exact: true }).click();
  await first.getByText("معاينة دفتر هذا المتصفح", { exact: true }).click();
  await first.getByText("تنزيل نسخة قبل النقل").click();
  assert.equal(posts, 0);
  first.on("dialog", (d) => d.accept());
  await first.getByText("تأكيد الاستعادة").click();
  await first.locator(".balance").getByText("17.321").waitFor();
  assert.equal(posts, 1);
  const original = await first.evaluate(
    () =>
      new Promise((resolve) => {
        const r = indexedDB.open("daftari-owner");
        r.onsuccess = () => {
          const q = r.result.transaction("book").objectStore("book").get(1);
          q.onsuccess = () => resolve(q.result);
        };
      }),
  );
  assert.deepEqual(original, local);
  await other.bringToFront();
  await other.evaluate(() => window.dispatchEvent(new Event("online")));
  await other.locator(".balance").getByText("17.321").waitFor();
  await first.goto(url + "/admin/");
  await first.getByText("تسجيل الخروج", { exact: true }).click();
  await first.locator("input[name=email]").waitFor();
  await first.reload();
  await first.locator("input[name=email]").waitFor();
  console.log(
    "Private browser fixture passed refresh, preview with zero writes, backup, import, unchanged IndexedDB, second device sync and logout",
  );
} finally {
  await browser.close();
  await server?.close();
}
