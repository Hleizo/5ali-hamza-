import { Router, type Request, type Response } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { demo } from "../domain/demo.js";
import { interpret } from "../assistant/service.js";
import { Exhausted, sensitive, type Intent, type Provider } from "../assistant/cloudflare.js";

const question = z.strictObject({
  question: z.string().trim().min(1).max(1500),
});
const readOnlyTools = new Set<Intent["tool"]>([
  "overview",
  "cash",
  "cashFlow",
  "summary",
  "profit",
  "comparison",
  "expenses",
  "receivables",
  "payables",
  "overdue",
  "customerStatement",
  "supplierStatement",
  "transactions",
  "sales",
  "purchases",
  "invoices",
  "warehouses",
  "performance",
  "inventory",
  "lowStock",
  "movements",
  "company",
  "documents",
  "appointments",
  "reminders",
  "tasks",
  "priorities",
  "search",
  "projection",
  "help",
  "clarify",
]);
const dailyBudget = { day: "", reserved: 0 };

function reserve(units: number) {
  const day = new Date().toISOString().slice(0, 10);
  if (dailyBudget.day !== day) {
    dailyBudget.day = day;
    dailyBudget.reserved = 0;
  }
  if (units < 1 || dailyBudget.reserved + units > 1000) return false;
  dailyBudget.reserved += units;
  return true;
}

export function demoAssistantRoutes(provider?: Provider) {
  const router = Router();
  const perMinute = rateLimit({
    windowMs: 60000,
    limit: 5,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { error: "Demo request limit reached" },
  });
  const perDay = rateLimit({
    windowMs: 86400000,
    limit: 10,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { error: "Demo daily request limit reached" },
  });

  router.get("/status", (_req, res) => {
    res.json({ enabled: !!provider?.enabled });
  });
  router.post(
    "/ask",
    perMinute,
    perDay,
    async (req: Request, res: Response) => {
      const parsed = question.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: "Invalid question" });
        return;
      }
      if (!provider?.enabled) {
        res.json({ local: "unconfigured" });
        return;
      }
      if (sensitive(parsed.data.question)) {
        res.json({ local: "private" });
        return;
      }

      const request = provider.request(parsed.data.question, []);
      if (!reserve(request.units)) {
        res.json({ local: "quota" });
        return;
      }
      const stop = new AbortController();
      res.once("close", () => {
        if (!res.writableEnded) stop.abort();
      });
      try {
        const { plan } = await request.run(stop.signal);
        if (!plan.actions.every((action) => readOnlyTools.has(action.tool))) {
          res.json({
            parts: [
              {
                text: plan.english
                  ? "Demo mode can answer questions about sample data, but cannot create or save transactions."
                  : "النسخة التجريبية تجيب عن بيانات العينة فقط، ولا تنشئ أو تحفظ حركات.",
                links: [],
              },
            ],
          });
          return;
        }
        const response = interpret(demo(), "", plan.english, plan.actions);
        res.json({
          parts: response.parts.map((part) => ({
            text: part.text,
            links: [],
            ...(part.suggestion ? { suggestion: part.suggestion } : {}),
          })),
        });
      } catch (error) {
        res.json({ local: error instanceof Exhausted ? "quota" : "offline" });
      }
    },
  );
  return router;
}
