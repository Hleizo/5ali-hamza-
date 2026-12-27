import {assistantRoutes} from "./assistant.js"
import type {Provider} from "../assistant/cloudflare.js"
import express, {
  Router,
  type Request,
  type Response,
  type NextFunction,
} from "express";
import { createHash } from "node:crypto";
import { z } from "zod";
import { Problem, type Database } from "../types/database.js";
import { lists, unpack, prepare, command } from "../services/book.js";
import {
  ledger,
  customer,
  report,
  projection,
  postEntry,
  reverse,
} from "../domain/accounting.js";
import { schema, by } from "../domain/model.js";
import { query, normalize } from "../domain/query.js";

const hash = z.string().regex(/^[a-f0-9]{64}$/);
const kinds: Record<string, string> = {
  sales: "sale",
  purchases: "buy",
  expenses: "expense",
  payments: "out",
  receipts: "in",
  transfers: "transfer",
  stock: "stock",
  moves: "move",
  receivables: "ar",
  payables: "ap",
  deposits: "deposit",
  withdrawals: "withdraw",
  returns: "returnSale",
  purchaseReturns: "returnBuy",
  opening: "open",
  counts: "count",
};
const alias: Record<string, string> = {
  companies: "contacts",
  customers: "contacts",
  suppliers: "contacts",
  inventory: "products",
  cashboxes: "accounts",
  banks: "accounts",
  appointments: "tasks",
  reminders: "tasks",
  documents: "docs",
  receiptDocuments: "docs",
  quotations: "docs",
  datasheets: "docs",
  transactions: "entries",
  invoices: "entries",
  settings: "profile",
  owner: "profile",
  admin: "profile",
  attachments: "files",
  "audit-log": "audit",
  schedule: "tasks",
};
const allowed = z.enum([
  ...lists,
  "profile",
  "audit",
  "seen",
  "journal",
  "movements",
  "dashboard",
  "reports",
  "search",
  "backup",
  "items",
  "categories",
  "schedule",
  "audit-log",
  "balances",
  "reverse",
  ...Object.keys(alias),
  ...Object.keys(kinds),
]);
const image = (data: Buffer, type: string) =>
  type === "image/png"
    ? data.subarray(0, 8).toString("hex") === "89504e470d0a1a0a"
    : type === "image/jpeg"
      ? data[0] === 255 && data[1] === 216 && data[2] === 255
      : type === "image/webp"
        ? data.toString("ascii", 0, 4) === "RIFF" &&
          data.toString("ascii", 8, 12) === "WEBP"
        : type === "application/pdf" &&
          data.toString("ascii", 0, 5) === "%PDF-";
export function business(factory: (token: string, id: string) => Database,provider?:Provider) {
  const router = Router();
  function db(req: Request, res: Response) {
    return factory(res.locals.token, req.ownerId!);
  }
  router.use("/assistant",assistantRoutes(db,provider))
  router.put(
    "/files/:hash",
    express.raw({
      limit: "15mb",
      type: ["image/png", "image/webp", "image/jpeg", "application/pdf"],
    }),
    async (req, res) => {
      const key = hash.parse(req.params.hash),
        mime = req.get("Content-Type") || "";
      if (
        !Buffer.isBuffer(req.body) ||
        !image(req.body, mime) ||
        createHash("sha256").update(req.body).digest("hex") !== key
      )
        throw new Problem(422, "نوع الملف أو محتواه غير صالح");
      await db(req, res).upload(key, req.body, mime);
      res.sendStatus(204);
    },
  );
  router.get("/files/:hash", async (req, res) => {
    const key = hash.parse(req.params.hash),
      file = await db(req, res).download(key);
    const data = Buffer.from(await file.arrayBuffer());
    if (
      !image(data, file.type) ||
      createHash("sha256").update(data).digest("hex") !== key
    )
      throw new Problem(422);
    res.set("Content-Disposition", "attachment").type(file.type).send(data);
  });
  router.get("/book", async (req, res) => {
    const since = z.coerce
      .number()
      .int()
      .min(-1)
      .parse(req.query.since ?? -1);
    const raw = await db(req, res).read(since);
    if (raw.rev === since) {
      res.status(204).end();
      return;
    }
    res.json(unpack(raw));
  });
  async function write(req: Request, res: Response) {
    const storage = db(req, res),
      current = unpack(await storage.read(-1));
    let input = z.record(z.string(), z.unknown()).parse(req.body);
    const requestHash = createHash("sha256")
      .update(JSON.stringify([req.params.resource ?? "book", input]))
      .digest("hex");
    const prior = current.book.audit.find((a) => a.key === input.key);
    if (prior) {
      if (JSON.parse(prior.after || "null")?.requestHash !== requestHash)
        throw new Problem(409, "استُخدم رقم العملية مع بيانات مختلفة.");
      res.json(current);
      return;
    }
    const resource = req.params.resource;
    if (typeof resource === "string") {
      const name = allowed.parse(resource);
      const target = alias[name] || name;
      if (
        ![...lists, "profile", "seen"].includes(target) &&
        !kinds[name] &&
        name !== "reverse"
      )
        throw new Problem(405);
      const { rev, key, action, reason } = input;
      const data = z.record(z.string(), z.unknown()).parse(input.data);
      const replace = z.string().optional().parse(data.replace);
      const why = z.string().optional().parse(reason);
      let patch: unknown;
      if (kinds[name] || target === "entries" || name === "reverse") {
        const copy = structuredClone(current.book);
        if (name === "reverse")
          reverse(
            copy,
            z.uuid().parse(data.id),
            z.string().trim().min(1).parse(reason),
          );
        else
          postEntry(
            copy,
            schema.shape.entries.element.parse({
              ...data,
              kind: kinds[name] || data.kind,
            }),
            replace || "",
            why,
          );
        patch = {
          profile: copy.profile,
          entries: copy.entries.filter(
            (e) =>
              JSON.stringify(e) !==
              JSON.stringify(by(current.book.entries, e.id)),
          ),
          tasks: copy.tasks,
        };
      } else
        patch = {
          [target]:
            target === "profile"
              ? data
              : target === "seen"
                ? [data.key]
                : [data],
        };
      input = { rev, key, action: action || name, reason, patch };
    }
    const c = command.parse(input);
    if (c.rev !== current.book.rev) {
      throw new Problem(
        409,
        "تغيّر الدفتر على جهاز آخر. راجع أحدث البيانات قبل إعادة الحفظ.",
      );
    }
    const sizes = new Map<string, number>();
    for (const f of c.patch.files ?? [])
      if (!by(current.book.files, f.id))
        sizes.set(f.hash, await storage.size(hash.parse(f.hash), f.type));
    const { changes } = prepare(current.book, c, sizes);
    changes.meta.after.requestHash = requestHash;
    await storage.commit(c.rev, c.key, changes);
    res.json(unpack(await storage.read(-1)));
  }
  router.post("/book", write);
  router.post("/:resource", write);
  router.get("/:resource", async (req, res) => {
    const name = allowed.parse(req.params.resource),
      key = alias[name] || name;
    const { book: b, ledger: packed } = unpack(await db(req, res).read(-1));
    const q = z
      .object({
        w: z.uuid().or(z.literal("")).default(""),
        from: z.iso.date().default("0001-01-01"),
        to: z.iso.date().default("9999-12-31"),
        offset: z.coerce.number().int().nonnegative().default(0),
        limit: z.coerce.number().int().min(1).max(200).default(50),
        q: z.string().max(300).default(""),
        category: z.string().default(""),
        account: z.string().default(""),
        id: z.string().optional(),
      })
      .parse(req.query);
    if (key === "reverse") throw new Problem(405);
    if (key === "profile") {
      res.json(b.profile);
      return;
    }
    if (key === "backup") {
      res.json(b);
      return;
    }
    if (key === "balances") {
      res.json({ cash: packed.cash, stock: packed.stock, debts: packed.debts });
      return;
    }
    const l = ledger(b);
    if (key === "search") {
      res.json(query(b, l, q.w, q.q));
      return;
    }
    if (key === "reports" || key === "dashboard") {
      const result = report(b, l, q.w, q.from, q.to, q.account, q.category);
      res.json({ rev: b.rev, ...result, projection: projection(result, q.to) });
      return;
    }
    const rows =
      name === "receivables" || name === "payables"
        ? [...l.debts.values()].filter(
            (d) => customer(d.e) === (name === "receivables") && d.left > 0,
          )
        : key === "accounts"
          ? b.accounts.map((x) => ({ ...x, balance: l.cash.get(x.id) || 0 }))
          : key === "products"
            ? b.products.map((x) => ({
                ...x,
                stock: l.stock.get(x.id) ?? { qty: "0", worth: 0 },
              }))
            : key === "categories"
              ? b.warehouses.map((x) => ({
                  w: x.id,
                  expenses: x.categories,
                  units: x.units,
                  fields: x.fields,
                }))
              : key === "journal"
                ? l.journal
                : key === "movements"
                  ? l.movements
                  : key === "items"
                    ? l.events.flatMap((e) =>
                        e.lines.map((x) => ({
                          ...x,
                          entry: e.id,
                          w: e.w,
                          date: e.date,
                        })),
                      )
                    : kinds[name]
                      ? l.events.filter((e) => e.kind === kinds[name])
                      : b[key as (typeof lists)[number] | "audit" | "seen"];
    const filtered = (rows as unknown[]).filter((row) => {
      const data = row as Record<string, unknown>;
      const x = (data.e ?? data) as Record<string, unknown>;
      if (q.id && x.id !== q.id) return false;
      if (q.w && x.w !== undefined && x.w !== q.w) return false;
      if (x.date && (String(x.date) < q.from || String(x.date) > q.to))
        return false;
      if (
        (name === "banks" && !x.bank) ||
        (name === "cashboxes" && x.bank) ||
        (name === "invoices" &&
          !["buy", "sale", "returnSale", "returnBuy"].includes(
            String(x.kind),
          )) ||
        (name === "receiptDocuments" && x.kind !== "receipt") ||
        (name === "quotations" && x.kind !== "quote") ||
        (name === "datasheets" && x.kind !== "sheet")
      )
        return false;
      return !q.q || normalize(JSON.stringify(row)).includes(normalize(q.q));
    });
    res.json({
      rev: b.rev,
      total: filtered.length,
      items: filtered.slice(q.offset, q.offset + q.limit),
    });
  });
  router.use(
    (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
      const status =
        err instanceof Problem
          ? err.status
          : err instanceof Error && "status" in err && err.status === 413
            ? 413
            : err instanceof z.ZodError
              ? 422
              : err instanceof Error && /^[\u0600-\u06ff]/.test(err.message)
                ? 422
                : 500;
      res.status(status).json({
        error:
          err instanceof Error && /^[\u0600-\u06ff]/.test(err.message)
            ? err.message
            : "تعذّر إتمام العملية. راجع البيانات والاتصال.",
      });
    },
  );
  return router;
}
