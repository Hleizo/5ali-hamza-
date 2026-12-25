import React, { useState } from "react";
import { Analytics } from "./Analytics";
import {
  SlidersHorizontal,
  FileDown,
  FileSpreadsheet,
  ChevronDown,
} from "lucide-react";
import {
  Eye,
  EyeOff,
  ArrowDownLeft,
  ArrowUpRight,
  FilePlus2,
  ReceiptText,
  ChevronLeft,
  ChartColumn,
  ArrowLeft,
  Wallet,
  ChartSpline,
  ArrowRightLeft,
  ClipboardCheck,
  BanknoteArrowUp,
  BanknoteArrowDown,
} from "lucide-react";
import {
  Book,
  Kind,
  by,
  kinds,
  today,
  end,
  month,
  shift,
  sum,
  scope,
  fils,
  format,
} from "./model";
import {
  report,
  ledger,
  projection,
  customer,
  dues,
  due,
  state,
  isInvoice,
  reverse,
  inRange,
} from "./accounting";
import {
  useApp,
  AmountColumn,
  useFilter,
  Money,
  Row,
  EntryRow,
  Statement,
  Link,
  Heading,
  Empty,
  Tabs,
  Range,
  Field,
  Toggle,
  options,
  wh,
  name,
  validMessage,
} from "./ui";
import { Reminder } from "./Planner";
import { Attachment, download } from "./files";
import { agenda } from "./reminders";
export function Finance() {
  const { route, b, go, w, from, to } = useApp();
  switch (route.page) {
    case "home":
      return <Home />;
    case "cash":
      return <Cash />;
    case "debts":
      return <Debts />;
    case "reports":
      return <Reports />;
    case "projection":
      return <Projection />;
    case "contact":
      return <Contact />;
    case "detail":
    case "correct":
      return <Detail />;
    case "review":
      return <Review />;
    default: {
      const kind = route.page as Kind,
        list = b.entries
          .filter(scope(w))
          .filter(
            (e) =>
              e.kind === kind &&
              inRange(from, to)(e) &&
              (!route.filter || e.category === route.filter),
          )
          .sort((a, c) => a.date.localeCompare(c.date));
      return (
        <>
          <Row
            title="إجمالي الفترة"
            note={route.filter || from + " — " + to}
            end={
              <Money
                n={sum(list, (x) => (x.draft || x.reversed ? 0 : x.amount))}
              />
            }
          />
          <Link on={() => go("entry", { kind, w })}>+ {kinds[kind]}</Link>
          <Statement entries={list} />
        </>
      );
    }
  }
}
const shortcuts = [
  ["in", "قبض", ArrowDownLeft],
  ["out", "دفع", ArrowUpRight],
  ["expense", "مصروف", ReceiptText],
  ["sale", "فاتورة بيع", FilePlus2],
] as const;

// This is decorative linework. All data marks live in CashComparison.
function moveRibbon(e: React.PointerEvent<HTMLElement>) {
  const card = e.currentTarget;
  if (
    e.type === "pointerleave" ||
    e.type === "pointercancel" ||
    e.type === "pointerup"
  ) {
    card.style.removeProperty("--drift");
    card.style.removeProperty("--rise");
    return;
  }
  const { left, top, width, height } = card.getBoundingClientRect();
  card.style.setProperty(
    "--drift",
    ((e.clientX - left) / width - 0.5) * 16 + "px",
  );
  card.style.setProperty(
    "--rise",
    ((e.clientY - top) / height - 0.5) * 12 + "px",
  );
}
function Ribbon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 500 300"
      preserveAspectRatio="xMinYMid slice"
      className="ribbon"
    >
      <defs>
        <linearGradient id="thread" x1="0" y1="0" x2="1" y2=".5">
          <stop stopColor="#97fff3" />
          <stop offset=".5" stopColor="#b6aeff" />
          <stop offset="1" stopColor="#826ef7" stopOpacity="0" />
        </linearGradient>
      </defs>
      <g stroke="url(#thread)" fill="none" strokeWidth=".95">
        {Array.from({ length: 29 }, (_, i) => (
          <path
            key={i}
            className={i === 7 ? "pulse" : undefined}
            pathLength={i === 7 ? 550 : undefined}
            d={`M-60 ${18 + i * 4} C70 ${-50 + i * 5},82 ${240 - i * 3.5},204 ${121 + i * 1.4} S284 ${65 + i * 4},406 ${-18 + i * 3.5}`}
          />
        ))}
      </g>
    </svg>
  );
}
function CashComparison() {
  const { r, go, hidden } = useApp();
  const [compare, set] = useState(false);
  const pairs = compare
    ? ([
        ["إلنا", r.ar],
        ["علينا", r.ap],
      ] as const)
    : ([
        ["المقبوضات", r.incoming],
        ["المدفوعات", r.outgoing],
      ] as const);
  const ceiling = Math.max(1, pairs[0][1], pairs[1][1]);
  return (
    <section className="comparison surface">
      <div className="spread">
        <h2>
          <ChartColumn />
          {compare ? "الذمم الحالية" : "حركة الصندوق"}
        </h2>
        <button
          className="compare-switch"
          aria-pressed={compare}
          onClick={() => set(!compare)}
        >
          {compare ? "الصندوق" : "الذمم"}
          <ChartSpline />
        </button>
      </div>
      <div key={String(compare)}>
        {pairs.map(([label, n], i) => (
          <button
            key={label}
            className="comparison-row"
            onClick={() =>
              compare
                ? go("debts", {
                    tab: i ? "علينا للموردين" : "إلنا عند العملاء",
                  })
                : go("cash")
            }
          >
            <span className="spread">
              {label}
              <Money n={n} />
            </span>
            <span className="track">
              <span
                style={{ width: hidden ? "0" : (100 * n) / ceiling + "%" }}
              />
            </span>
          </button>
        ))}
      </div>
      <button
        className="report-link"
        onClick={() => go(compare ? "debts" : "reports")}
      >
        {compare ? "عرض الذمم" : "عرض التقارير"}
        <ArrowLeft />
      </button>
    </section>
  );
}
function Home() {
  const { r, w, go, hidden, privacy, from, to } = useApp();
  const [expanded, expand] = useState(false);
  const flows = r.flows.slice(-3).reverse();
  return (
    <div className="overview">
      <div className="overview-balance">
        <section
          className="vault"
          onPointerDown={moveRibbon}
          onPointerMove={moveRibbon}
          onPointerLeave={moveRibbon}
          onPointerCancel={moveRibbon}
          onPointerUp={moveRibbon}
        >
          <Ribbon />
          <div className="balanceLabel">
            <Wallet /> رصيد الصندوق الآن
            <button
              className="icon"
              aria-label={hidden ? "إظهار المبالغ" : "إخفاء المبالغ"}
              onClick={privacy}
              aria-pressed={hidden}
            >
              {hidden ? <EyeOff /> : <Eye />}
            </button>
            <button
              className="expand-chart"
              aria-expanded={expanded}
              aria-label="مقارنة الأرصدة"
              onClick={() => expand(!expanded)}
            >
              <ChartColumn />
            </button>
          </div>
          <button className="balance" onClick={() => go("cash")}>
            <Money n={r.current} big />
          </button>
          <div className="vault-foot">
            <button onClick={() => go("debts", { tab: "إلنا عند العملاء" })}>
              <span>
                <ArrowDownLeft />
                إلنا
                <ChevronLeft />
              </span>
              <Money n={r.ar} />
            </button>
            <button onClick={() => go("debts", { tab: "علينا للموردين" })}>
              <span>
                <ArrowUpRight />
                علينا
                <ChevronLeft />
              </span>
              <Money n={r.ap} />
            </button>
          </div>
        </section>
        <div
          inert={!expanded}
          className={"flow-panel " + (expanded ? "open" : "")}
        >
          <div>
            <CashComparison />
          </div>
        </div>
        <div className="shortcuts">
          {shortcuts.map(([kind, text, Glyph]) => (
            <button
              key={kind}
              aria-label={"إضافة " + text}
              onClick={() => go("entry", { w, kind })}
            >
              <span className={"symbol " + kind}>
                <Glyph />
              </span>
              {text}
            </button>
          ))}
        </div>
        <Reminder />
      </div>
      <div className="overview-history">
        <section className="recent surface">
          <Heading
            action={
              <Link on={() => go("cash")}>
                عرض الكل
                <ChevronLeft />
              </Link>
            }
          >
            آخر الحركات
          </Heading>
          {(from !== month() || to !== end()) && (
            <small>
              <bdi>
                {from} — {to}
              </bdi>
            </small>
          )}
          <AmountColumn values={flows.map((j) => j.amount)}>
            {flows.map((j) => (
              <EntryRow key={j.e.id} e={j.e} n={j.amount} />
            ))}
          </AmountColumn>
          {!flows.length && (
            <Empty
              action={
                <Link on={() => go("entry", { kind: "expense", w })}>
                  إضافة مصروف
                </Link>
              }
            >
              ما في حركات لهذا الشهر
            </Empty>
          )}
        </section>
        <CashComparison />
        {!w && (
          <section className="surface">
            <Breakdown />
          </section>
        )}
      </div>
    </div>
  );
}
function Breakdown() {
  const { b, l, from, to, go, switchW } = useApp();
  return (
    <>
      <Heading>حسب المستودع</Heading>
      {b.warehouses.map((t) => {
        const r = report(b, l, t.id, from, to);
        return (
          <Row
            key={t.id}
            title={t.name}
            note={
              <>
                إلنا <Money n={r.ar} /> · علينا <Money n={r.ap} />
              </>
            }
            end={<Money n={r.current} />}
            on={() => {
              switchW(t.id);
              go("cash");
            }}
          />
        );
      })}
    </>
  );
}
function Cash() {
  const { b, l, w, from, to, go } = useApp(),
    [ac, set] = useFilter("account", "");
  const r = report(b, l, w, from, to, ac);
  return (
    <>
      <Link cls="forecast-link" on={() => go("projection")}>
        <ChartSpline />
        المتاح بعد سداد المستحقات
        <ChevronLeft />
      </Link>
      <section className="surface cash-statement">
        <Field
          label="الحساب"
          v={ac}
          set={set}
          options={options(b.accounts.filter(scope(w)), "كل الحسابات")}
        />
        <Row title="أول الفترة" note={from} end={<Money n={r.starting} />} />
        <Row title="المقبوضات" end={<Money n={r.incoming} />} />
        <Row title="المدفوعات" end={<Money n={r.outgoing} />} />
        <Row
          title="آخر الفترة"
          cls="final"
          note={to}
          end={<Money n={r.closing} />}
        />
      </section>
      <div className="actions cash-actions">
        {(
          [
            ["deposit", BanknoteArrowDown],
            ["withdraw", BanknoteArrowUp],
            ["transfer", ArrowRightLeft],
            ["count", ClipboardCheck],
          ] as const
        ).map(([kind, Glyph]) => (
          <Link key={kind} on={() => go("entry", { kind, w })}>
            <Glyph />
            {kinds[kind]}
          </Link>
        ))}
      </div>
      {w &&
        b.accounts
          .filter((a) => !a.w)
          .map((a) => (
            <Row
              key={a.id}
              title={a.name}
              note="مشترك · خارج رصيد المستودع"
              end={<Money n={l.cash.get(a.id) || 0} />}
            />
          ))}
      {!w && <Breakdown />}
      <Heading>كشف الحركات</Heading>
      <Statement
        flows={r.flows}
        empty={
          <>
            ما في حركات لهذا الشهر
            <br />
            <Link on={() => go("entry", { kind: "deposit", w })}>
              إيداع المالك
            </Link>
          </>
        }
      />
    </>
  );
}
function Debts() {
  const { route, r } = useApp(),
    tabs = ["إلنا عند العملاء", "علينا للموردين"],
    [tab, set] = useFilter("tab", route.tab || tabs[0]),
    ar = tab === tabs[0];
  const data = r.debts.filter((d) => customer(d.e) === ar);
  return (
    <>
      <Tabs items={tabs} v={tab} set={set} />
      <Row title="المتبقي الآن" end={<Money n={ar ? r.ar : r.ap} />} />
      <Statement entries={data.map((d) => d.e)} asDebt />
    </>
  );
}
function Contact() {
  const { b, l, w, go, route, from, to } = useApp(),
    id = route.id!,
    c = by(b.contacts, id)!,
    [dates, set] = useFilter("dates", [from, to]);
  if (!c) return <Empty />;
  const entries = l.events.filter((e) => e.contact === id),
    list = entries.filter(scope(w)),
    last = list.filter((e) => e.kind === "in" || e.kind === "out").at(-1);
  const totals = (w: string) => {
    const ds = [...l.debts.values()].filter(
      (d) => d.e.contact === id && scope(w)(d.e),
    );
    return (
      <Row
        key={w}
        title={wh(b, w)}
        note={
          <>
            إلنا <Money n={sum(ds, (x) => (customer(x.e) ? x.left : 0))} /> ·
            علينا <Money n={sum(ds, (x) => (customer(x.e) ? 0 : x.left))} />
          </>
        }
      />
    );
  };
  return (
    <>
      <h2>{c.name}</h2>
      <p>
        {c.company} <bdi dir="ltr">{c.phone}</bdi>
      </p>
      <small>
        {c.notes} {c.terms && " · مهلة الدفع " + c.terms + " يوم"}
      </small>
      <div className="actions">
        <Link on={() => go("edit", { kind: "contact", id })}>تعديل</Link>
        {(["in", "out", "sale", "buy"] as const).map((kind) => (
          <Link key={kind} on={() => go("entry", { kind, contact: id, w })}>
            {kinds[kind]}
          </Link>
        ))}
      </div>
      {b.warehouses
        .filter((x) => entries.some((e) => e.w === x.id))
        .map((x) => totals(x.id))}
      {totals("")}
      {last && (
        <>
          <h3>آخر دفعة · {last.date}</h3>
          <EntryRow e={last} />
        </>
      )}
      <Heading>أعمار الذمم</Heading>
      {list.map((e) => {
        const d = l.debts.get(e.id);
        if (!d?.left) return null;
        const day = due(d) || e.date,
          age = Math.floor((Date.parse(today()) - Date.parse(day)) / 86400000);
        return (
          <Row
            key={e.id}
            title={
              <>
                {kinds[e.kind]} · <bdi>{e.ref}</bdi>
              </>
            }
            note={
              <>
                {due(d) || "بدون موعد"} · {age > 0 ? age + " يوم" : "جارٍ"} ·{" "}
                {state(d)}
                <br />
                مدفوع <Money n={d.paid} />
              </>
            }
            end={<Money n={d.left} />}
            on={() => go("detail", { id: e.id })}
          />
        );
      })}
      <Range a={dates[0]} b={dates[1]} set={(a, b) => set([a, b])} />
      <Link
        on={() =>
          go("document", {
            kind: "statement",
            contact: id,
            date: dates[0],
            filter: dates[1],
            w,
          })
        }
      >
        كشف قابل للطباعة
      </Link>
      <Statement entries={list.filter(inRange(dates[0], dates[1]))} />
    </>
  );
}
function Detail() {
  const { route, b, l, go, save, notify } = useApp(),
    e = by(b.entries, route.id!)!,
    [reason, set] = useState(""),
    [preview, show] = useState<Book>();
  if (!e) return <Empty />;
  const d = l.debts.get(e.id),
    links = l.events.filter(
      (x) => x.alloc.some((a) => a.id === e.id) || x.parent === e.id,
    );

  const edit = () =>
    go("entry", {
      kind: e.kind,
      id: e.id,
      w: e.w,
      contact: e.contact,
      invoice: e.parent,
    });
  function simulate() {
    try {
      const next = structuredClone(b);
      reverse(next, e.id, reason);
      ledger(next);
      show(next);
    } catch (err) {
      notify(validMessage(err));
    }
  }
  return (
    <>
      <h2>
        {kinds[e.kind]} · <bdi>{e.ref}</bdi>
      </h2>
      <Row
        title={name(b, e)}
        note={
          <>
            {wh(b, e.w)} · <bdi>{e.date}</bdi>
          </>
        }
        end={<Money n={e.amount} />}
        on={e.contact ? () => go("contact", { id: e.contact }) : undefined}
      />
      <p>
        {e.reversed
          ? "معكوس · " + e.reason
          : e.draft
            ? "مسودة"
            : d
              ? state(d)
              : "مرحّل"}
      </p>
      {e.account && (
        <small>
          {by(b.accounts, e.account)?.name} · {e.method}{" "}
          {e.dest && by(b.accounts, e.dest)?.name}
        </small>
      )}
      <p>
        {e.category} {e.notes} <bdi>{e.external}</bdi>
      </p>
      {e.lines.map((line, i) => (
        <Row
          key={i}
          title={
            <>
              {line.name}
              {!line.product &&
                !line.service &&
                !line.cost &&
                e.kind === "sale" && (
                  <small className="amber">
                    بضاعة غير متتبعة · التكلفة ناقصة
                  </small>
                )}
            </>
          }
          note={
            <>
              <bdi>{line.qty}</bdi> {line.unit} × <bdi>{line.price}</bdi>
            </>
          }
        />
      ))}
      {d && (
        <>
          <Row title="المدفوع" end={<Money n={d.paid} />} />
          {!!d.returned && <Row title="مرتجع" end={<Money n={d.returned} />} />}
          <Row title="المتبقي" cls="final" end={<Money n={d.left} />} />
          {dues(d).map((i, j) => (
            <Row
              key={j}
              title={i.date || "بدون تاريخ استحقاق"}
              end={<Money n={i.amount} />}
            />
          ))}
          {!!d.left && (
            <div className="actions">
              <Link
                on={() =>
                  go("entry", {
                    kind: customer(e) ? "in" : "out",
                    invoice: e.id,
                    w: e.w,
                    contact: e.contact,
                  })
                }
              >
                {customer(e) ? "تسجيل قبض" : "تسجيل دفع"}
              </Link>
              <Link
                on={() =>
                  go("task", { invoice: e.id, contact: e.contact, w: e.w })
                }
              >
                إضافة تذكير
              </Link>
            </div>
          )}
        </>
      )}
      {e.alloc.map((a) => {
        const x = l.debts.get(a.id);
        if (!x) return null;
        return (
          <React.Fragment key={a.id}>
            <Heading>توزيع الدفعة</Heading>
            <EntryRow e={x.e} />
            <Row title="من هذه الدفعة" end={<Money n={a.amount} />} />
            <Row title="إجمالي المدفوع" end={<Money n={x.paid} />} />
            <Row title="المتبقي" end={<Money n={x.left} />} />
          </React.Fragment>
        );
      })}
      {e.alloc.length > 0 && (
        <p className="quiet">تغيّر الصندوق بقيمة الدفعة الفعلية فقط.</p>
      )}
      {links.map((x) => (
        <EntryRow key={x.id} e={x} />
      ))}
      {e.file && <Attachment id={e.file} />}
      {!e.reversed && (
        <div className="actions">
          {e.draft ? (
            <Link on={edit}>تعديل المسودة</Link>
          ) : (
            <>
              {(isInvoice(e) || e.kind === "in" || e.kind === "out") && (
                <Link
                  on={() =>
                    go("document", {
                      kind: isInvoice(e) ? "invoice" : "receipt",
                      id: e.id,
                      w: e.w,
                      contact: e.contact,
                    })
                  }
                >
                  معاينة وطباعة
                </Link>
              )}
              {["sale", "buy"].includes(e.kind) && (
                <Link
                  on={() =>
                    go("entry", {
                      kind: e.kind === "sale" ? "returnSale" : "returnBuy",
                      w: e.w,
                      invoice: e.id,
                      contact: e.contact,
                    })
                  }
                >
                  تسجيل مرتجع
                </Link>
              )}
              <Link on={edit}>تصحيح الحركة</Link>
              <Link on={() => go("capture", { id: e.id, w: e.w })}>
                إرفاق مستند
              </Link>
            </>
          )}
        </div>
      )}
      {!e.reversed && !e.draft && (
        <details>
          <summary className="red">عكس الحركة</summary>
          <Field
            label="السبب"
            v={reason}
            set={(s) => {
              set(s);
              show(undefined);
            }}
          />
          <Link on={simulate}>معاينة الأثر</Link>
          {preview && (
            <>
              <Impact next={preview} />
              <Link
                cls="red"
                on={async () => {
                  if (
                    confirm("تأكيد عكس الحركة؟") &&
                    (await save((copy) => reverse(copy, e.id, reason), {
                      action: "عكس حركة",
                      before: e,
                      after: by(preview.entries, e.id),
                      reason,
                    }))
                  )
                    go("review", {}, true);
                }}
              >
                تأكيد العكس
              </Link>
            </>
          )}
        </details>
      )}
    </>
  );
}
export function Impact({ next }: { next: Book }) {
  const { b, l } = useApp(),
    after = ledger(next),
    a = report(b, l, "", month(), end()),
    z = report(next, after, "", month(), end());
  return (
    <>
      <h3>أثر التصحيح</h3>
      {(["current", "ar", "ap"] as const).map((k, i) => (
        <Row
          key={k}
          title={["الصندوق", "إلنا", "علينا"][i]}
          note={
            <>
              قبل <Money n={a[k]} />
            </>
          }
          end={
            <>
              بعد <Money n={z[k]} />
            </>
          }
        />
      ))}
      {b.products.map((p) => {
        const x = l.stock.get(p.id),
          y = after.stock.get(p.id);
        return (x?.qty.eq(y?.qty || 0) && x.worth === y?.worth) ||
          (!x && !y) ? null : (
          <Row
            key={p.id}
            title={p.name}
            note={
              "قبل " + (x?.qty || 0) + " · بعد " + (y?.qty || 0) + " " + p.unit
            }
            end={<Money n={y?.worth || 0} />}
          />
        );
      })}
    </>
  );
}
function Review() {
  const { b, w, from, to } = useApp(),
    [dates, set] = useFilter("dates", [from, to]),
    [kind, type] = useFilter("type", ""),
    [contact, who] = useFilter("contact", ""),
    [warehouse, where] = useFilter("w", w),
    [amount, change] = useFilter("amount", "");
  let n = -1;
  try {
    n = fils(amount);
  } catch {}
  return (
    <>
      <Range a={dates[0]} b={dates[1]} set={(a, b) => set([a, b])} />
      <div className="pair">
        <Field label="المبلغ" type="decimal" v={amount} set={change} />
        <Field
          label="النوع"
          v={kind}
          set={type}
          options={[
            ["", "الكل"],
            ...(Object.entries(kinds) as [string, string][]),
          ]}
        />
      </div>
      <Field
        label="الشركة"
        v={contact}
        set={who}
        options={options(b.contacts, "الكل")}
      />
      <Field
        label="المستودع"
        v={warehouse}
        set={where}
        options={options(b.warehouses, "الكل")}
      />
      <Statement
        entries={b.entries
          .filter(scope(warehouse))
          .filter(inRange(dates[0], dates[1]))
          .filter(
            (e) =>
              (!contact || contact === e.contact) &&
              (!amount || e.amount === n) &&
              (!kind || e.kind === kind),
          )
          .sort((a, c) => a.date.localeCompare(c.date))}
      />
    </>
  );
}
function Projection() {
  const { b, r, w, l, go } = useApp(),
    [to, set] = useFilter("to", end()),
    [selected, choose] = useFilter<string[]>("selected", []);
  const tasks = agenda(b, l, w).filter(
    (t) => !t.done && t.date <= to && !t.invoice && t.estimate,
  );
  const extra = sum(
    tasks.filter((t) => selected.includes(t.id)),
    (t) => t.estimate,
  );
  const p = projection(r, to, selected, extra);
  const toggle = (key: string) =>
    choose(
      selected.includes(key)
        ? selected.filter((x) => x !== key)
        : [...selected, key],
    );
  return (
    <>
      <small>سيناريو تقديري لا يغيّر الصندوق</small>
      <Field label="حتى تاريخ" type="date" v={to} set={set} />
      <Row title="الرصيد الحالي" end={<Money n={r.current} />} />
      <Heading>المستحقات والمتأخرات</Heading>
      {p.obligations.map((i, j) => (
        <Row
          key={j}
          title={name(b, i.e)}
          note={i.date}
          end={<Money n={-i.amount} />}
          on={() => go("detail", { id: i.e.id })}
        />
      ))}
      {tasks.map((t) => (
        <Toggle key={t.id} v={selected.includes(t.id)} set={() => toggle(t.id)}>
          {t.title} <Money n={t.estimate} />
        </Toggle>
      ))}
      <Row
        cls="final"
        title={p.base < 0 ? "عجز متوقع" : "المتاح بعد السداد"}
        end={<Money key={p.base} n={p.base} />}
      />
      <Heading>مع تحصيلات مختارة</Heading>
      {p.optional.map((i, j) => (
        <Toggle
          key={j}
          v={selected.includes(i.e.id + i.date)}
          set={() => toggle(i.e.id + i.date)}
        >
          {name(b, i.e)} · {i.date} <Money n={i.amount} />
        </Toggle>
      ))}
      <Row
        title="مع التحصيل"
        cls="final"
        end={<Money key={p.result} n={p.result} />}
      />
      {p.unknown.length > 0 && (
        <>
          <Heading>بلا موعد · خارج الحساب</Heading>
          {p.unknown.map((x) => (
            <EntryRow key={x.e.id} e={x.e} asDebt />
          ))}
        </>
      )}
    </>
  );
}
export const metrics = [
  ["sales", "المبيعات", "صافي البيع قبل الضريبة − المرتجعات"],
  ["purchases", "المشتريات", "فواتير الشراء − المرتجعات"],
  ["receipts", "المقبوضات", "مجموع سندات القبض"],
  ["payments", "دفعات الموردين", "دفعات الشراء والذمم الافتتاحية"],
  ["expenses", "المصاريف", "المصاريف المستحقة والمدفوعة"],
  ["cost", "تكلفة البضاعة", "متوسط التكلفة × الكمية المباعة"],
  ["net", "صافي الحركة النقدية", "التدفقات الداخلة − الخارجة"],
  ["profit", "الربح التقديري", "صافي المبيعات − التكلفة − المصاريف"],
] as const;
function Reports() {
  const { b, w, l, from, to, go, notify, repo, period, hidden } = useApp(),
    [filters, toggle] = useState(false),
    [cat, set] = useFilter("cat", ""),
    [place, where] = useFilter("w", w);
  const all = report(b, l, place, from, to),
    r = report(b, l, place, from, to, "", cat);
  const prev = report(
    b,
    l,
    place,
    shift(month(from), 0, -1),
    shift(month(from), -1),
    "",
    cat,
  );
  async function exportReport(pdf: boolean) {
    try {
      const rows = metrics.map(([key, label]) => [
        label,
        r[key] === null ? "تكاليف ناقصة" : format(r[key]),
      ]);
      const data = [
        ...rows,
        ...r.categories.map((x) => [x.name, format(x.amount)]),
        ...r.entries.map((e) => [
          e.date + " " + e.ref + " " + kinds[e.kind] + " " + name(b, e),
          format(e.amount),
        ]),
      ];
      if (pdf) {
        const { makePDF } = await import("./pdf");
        download(
          await makePDF(
            {
              title: "تقرير " + wh(b, place),
              info: [from + " — " + to, cat],
              headers: ["البند", "د.أ"],
              rows: data,
              footer: b.profile.footer,
              english: false,
            },
            repo,
          ),
          "report.pdf",
        );
      } else {
        const write = (await import("write-excel-file/browser")).default;
        await write(
          [
            [wh(b, place), from + " — " + to],
            [cat || "البند", "د.أ"],
            ...data.map(([description, amount]) => {
              const n = Number(amount.replaceAll(",", "").replace("−", "-"));
              return [
                description,
                Number.isFinite(n) ? { value: n, format: "#,##0.000" } : amount,
              ];
            }),
          ],
          { rightToLeft: true, columns: [{ width: 58 }, { width: 26 }] },
        ).toFile("report.xlsx");
      }
    } catch {
      notify("تعذّر إنشاء التقرير");
    }
  }
  return (
    <>
      <div className="report-tools">
        <button
          className="filter-handle"
          aria-expanded={filters}
          onClick={() => toggle(!filters)}
        >
          <SlidersHorizontal />
          <span>
            {wh(b, place)}
            {cat && " · " + cat}
            <small>
              <bdi>
                {from} — {to}
              </bdi>
            </small>
          </span>
          <ChevronDown />
        </button>
        <div className="actions exports">
          <Link on={() => exportReport(true)}>
            <FileDown />
            تنزيل PDF
          </Link>
          <Link on={() => exportReport(false)}>
            <FileSpreadsheet />
            تنزيل Excel
          </Link>
        </div>
      </div>
      {(filters || from > to) && (
        <div className="surface report-filters">
          <Range a={from} b={to} set={period} />
          <div className="pair">
            <Field
              label="المستودع"
              v={place}
              set={where}
              options={options(b.warehouses, "الكل")}
            />
            <Field
              label="تصنيف المصروف"
              v={cat}
              set={set}
              options={[
                ["", "كل التصنيفات"],
                ...new Set([
                  ...all.categories.map((x) => x.name),
                  ...(cat ? [cat] : []),
                ]),
              ]}
            />
          </div>
        </div>
      )}
      {from > to ? (
        <p className="red" role="alert">
          اختر تاريخ نهاية بعد تاريخ البداية.
        </p>
      ) : (
        <>
          <small className="report-comparison">
            التغيّر عن الشهر السابق ·{" "}
            <bdi>{shift(month(from), 0, -1).slice(0, 7)}</bdi>
          </small>
          <Analytics key={[place, cat, from, to].join("/")} r={r} prev={prev} />
          <section className="surface report-details">
            <Heading>تفاصيل الأداء</Heading>
            {metrics.map(([key, label, formula], i) => {
              const n = r[key],
                old = prev[key];
              return (
                <details key={key}>
                  <summary>
                    <span className="spread flex-wrap">
                      {label}
                      {n === null ? "تكلفة ناقصة" : <Money n={n} />}
                    </span>
                    {n !== null && old !== null && (
                      <small>
                        التغيّر <Money n={n - old} signed />
                      </small>
                    )}
                  </summary>
                  <p>{formula}</p>
                  {key === "net" ? (
                    <Statement flows={r.flows} />
                  ) : (
                    <Statement
                      entries={
                        n === null
                          ? r.missing
                          : r.entries.filter(
                              (e) =>
                                [
                                  ["sale", "returnSale"],
                                  ["buy", "returnBuy"],
                                  ["in"],
                                  ["out"],
                                  ["expense"],
                                  ["sale", "returnSale", "returnBuy"],
                                  [],
                                  [
                                    "sale",
                                    "returnSale",
                                    "returnBuy",
                                    "expense",
                                  ],
                                ][i].includes(e.kind) &&
                                (key !== "payments" ||
                                  e.alloc.some(
                                    (x) =>
                                      l.debts.get(x.id)?.e.kind !== "expense",
                                  )),
                            )
                      }
                    />
                  )}
                </details>
              );
            })}
          </section>
          <section className="surface category-spend">
            <Heading>الصرف حسب التصنيف</Heading>
            {!r.categories.length && (
              <p className="quiet">لا توجد مصاريف في هذه الفترة</p>
            )}
            {r.categories.map((c) => (
              <button
                className="breakdown-item"
                key={c.name}
                onClick={() => go("expense", { filter: c.name })}
              >
                <span className="spread">
                  {c.name}
                  <Money n={c.amount} />
                </span>
                {!hidden && (
                  <span
                    className="spend-bar"
                    style={{
                      width:
                        (c.amount / Math.max(1, r.categories[0].amount)) * 100 +
                        "%",
                    }}
                  />
                )}
              </button>
            ))}
          </section>
          {!place && (
            <section className="surface">
              <Breakdown />
            </section>
          )}
        </>
      )}
    </>
  );
}
