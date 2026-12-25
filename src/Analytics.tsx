import React, { useState } from "react";
import {
  ChartNoAxesCombined,
  ChartPie,
  TrendingUp,
  ArrowDownLeft,
  ArrowUpRight,
  Wallet,
  ChevronLeft,
  EyeOff,
  ChartColumn,
  ChartSpline,
} from "lucide-react";
import type { Report } from "./accounting";
import { format, kinds, shift } from "./model";
import { Money, Statement, useApp } from "./ui";

const totals = [
  ["profit", "الربح التقديري", TrendingUp],
  ["incoming", "التدفقات الداخلة", ArrowDownLeft],
  ["outgoing", "التدفقات الخارجة", ArrowUpRight],
  ["net", "صافي الحركة", Wallet],
] as const;

const columns = [
  ["sales", "المبيعات"],
  ["purchases", "المشتريات"],
  ["receipts", "القبض"],
  ["payments", "الدفع"],
  ["expenses", "المصاريف"],
] as const;
type Reports = { r: Report; prev: Report };

function Columns({ r, prev }: Reports) {
  const [index, pick] = useState(0);
  const [metric, label] = columns[index];
  const values = columns.flatMap(([key]) => [r[key], prev[key]]);
  const high = Math.ceil(Math.max(0, ...values) / 4) * 4,
    low = Math.floor(Math.min(0, ...values) / 4) * 4,
    span = high - low || 1;
  const scale = (n: number) => ((n - low) * 100) / span + "%";
  if (!high && !low)
    return <div className="plot-empty">لا توجد حركة في الفترتين</div>;
  return (
    <>
      <div className="bars">
        <div aria-hidden="true" className="chart-guides">
          {[0, 1, 2, 3, 4].map((i) => {
            const tick = (high - (i * span) / 4) / 1000;
            return (
              <i key={i}>
                <bdi>
                  {Math.abs(tick) < 10000
                    ? tick
                    : new Intl.NumberFormat("en", {
                        notation: "compact",
                      }).format(tick)}
                </bdi>
              </i>
            );
          })}
          <b style={{ bottom: scale(0) }} />
        </div>
        {columns.map(([key, title], i) => (
          <button
            key={key}
            aria-pressed={index === i}
            aria-label={
              title + " " + format(r[key]) + " مقابل " + format(prev[key])
            }
            onClick={() => pick(i)}
            onFocus={() => pick(i)}
            onPointerEnter={(e) => {
              if (e.pointerType === "mouse") pick(i);
            }}
          >
            <span>
              {[r[key], prev[key]].map((n, j) => (
                <i
                  key={j}
                  style={{
                    height: (Math.abs(n) * 100) / span + "%",
                    bottom: scale(Math.min(n, 0)),
                    transformOrigin: n < 0 ? "top" : "bottom",
                    animationDelay: i * 48 + "ms",
                  }}
                />
              ))}
            </span>
            <small>{title}</small>
          </button>
        ))}
      </div>
      <div className="plot-values" aria-live="polite">
        <b>{label}</b>
        <span>
          <i />
          الفترة <Money n={r[metric]} />
        </span>
        <span>
          <i />
          الشهر السابق <Money n={prev[metric]} />
        </span>
      </div>
    </>
  );
}

// Each point is the closing balance of one date interval, including quiet days.
export function balances(r: Report, from: string, to: string) {
  const days = 1 + Math.round((Date.parse(to) - Date.parse(from)) / 86400000);
  if (!(days > 0)) return [];
  const count = Math.min(days, 31);
  const amounts = Array<number>(count).fill(0);
  for (const { e, amount } of r.flows) {
    const day = Math.round((Date.parse(e.date) - Date.parse(from)) / 86400000);
    amounts[Math.floor((day * count) / days)] += amount;
  }
  let running = r.starting;
  return [
    { day: from, n: running },
    ...amounts.map((amount, i) => ({
      day: shift(from, Math.ceil(((i + 1) * days) / count) - 1),
      n: (running += amount),
    })),
  ];
}
function BalanceLine({ r }: { r: Report }) {
  const { from, to } = useApp();
  const points = balances(r, from, to);
  const [index, pick] = useState(points.length - 1);
  if (!points.length) return null;
  const values = points.map((x) => x.n),
    lo = Math.min(...values),
    hi = Math.max(...values);
  const x = (i: number) => (1000 * i) / (points.length - 1),
    y = (n: number) => (hi === lo ? 100 : 180 - (160 * (n - lo)) / (hi - lo));
  const path = points
    .map(({ n }, i) => (i ? "H" + x(i) + " V" : "M0 ") + y(n))
    .join(" ");
  const point = points[index];
  return (
    <>
      <div className="line-plot" dir="ltr">
        <svg
          viewBox="0 0 1000 200"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="cash-area" x1="0" y1="0" x2="0" y2="1">
              <stop stopColor="#6750ed" stopOpacity=".32" />
              <stop offset="1" stopColor="#6750ed" stopOpacity=".04" />
            </linearGradient>
          </defs>
          <path d={path + " V200 H0 Z"} fill="url(#cash-area)" />
          <path
            d={path}
            pathLength="1"
            className="balance-path"
            vectorEffect="non-scaling-stroke"
            fill="none"
            stroke="#6046e4"
            strokeWidth="3"
          />
        </svg>
        <i style={{ left: x(index) / 10 + "%", top: y(point.n) / 2 + "%" }} />
        <input
          aria-label="تتبّع الرصيد"
          aria-valuetext={point.day + " " + format(point.n)}
          value={index}
          onChange={(e) => pick(Number(e.target.value))}
          type="range"
          min="0"
          max={points.length - 1}
        />
      </div>
      <div className="spread" dir="ltr">
        <small>{from}</small>
        <small>{to}</small>
      </div>
      <div className="plot-values">
        <b>{index === 0 ? "أول الفترة" : "الرصيد"}</b>
        <bdi>{point.day}</bdi>
        <Money n={point.n} />
      </div>
    </>
  );
}
const colors = [
  "#6146e6",
  "#1fbea6",
  "#fa9c50",
  "#ed6394",
  "#4887ea",
  "#ad75e5",
  "#d3a032",
  "#365a72",
  "#a43884",
  "#007868",
  "#7892c5",
  "#e65649",
];
function Distribution({ r }: { r: Report }) {
  const { hidden, l } = useApp();
  const [income, toggle] = useState(false);
  const [focus, select] = useState("");
  const total = income ? r.incoming : r.outgoing;
  // A single voucher can pay both a supplier and an expense.
  // Split its signed amount using the allocations behind that voucher.
  const grouped = new Map<string, Report["flows"]>();
  function add(title: string, row: Report["flows"][number]) {
    if (!row.amount) return;
    if (!grouped.has(title)) grouped.set(title, []);
    grouped.get(title)!.push(row);
  }
  for (const row of r.flows) {
    const { e, amount } = row;
    if (!amount || income !== amount > 0) continue;
    if (e.kind === "out") {
      const expense = e.alloc.reduce(
        (n, a) => (l.debts.get(a.id)?.e.kind === "expense" ? n + a.amount : n),
        0,
      );
      add("المصاريف", { ...row, amount: -expense });
      add("دفعات الموردين", { ...row, amount: amount + expense });
    } else add(e.kind === "in" ? "تحصيلات العملاء" : kinds[e.kind], row);
  }
  const list = Array.from(grouped, ([title, flows]) => ({
    title,
    flows,
    n: flows.reduce((a, f) => a + Math.abs(f.amount), 0),
  })).sort((a, b) => b.n - a.n);
  const current = list.find((g) => g.title === focus);
  return (
    <section className="surface cash-ring">
      <div className="plot-title">
        <h2>
          <ChartPie />
          توزيع النقد
        </h2>
        <div className="chart-switch">
          {["الخارج", "الداخل"].map((v, i) => (
            <button
              key={v}
              aria-pressed={income === !!i}
              onClick={() => {
                toggle(!!i);
                select("");
              }}
            >
              {v}
            </button>
          ))}
        </div>
      </div>
      {hidden ? (
        <Private />
      ) : !total ? (
        <div className="plot-empty">لا توجد تدفقات في هذه الفترة</div>
      ) : (
        <>
          <div className="cash-wheel" key={String(income)}>
            <svg viewBox="0 0 120 120" aria-hidden="true">
              {list.map(({ title, n }, i) => {
                const len = (100 * n) / total,
                  offset = list
                    .slice(0, i)
                    .reduce((v, x) => v + (100 * x.n) / total, 0);
                return (
                  <circle
                    key={title}
                    cx="60"
                    cy="60"
                    r="51"
                    pathLength="100"
                    fill="none"
                    stroke={colors[i % colors.length]}
                    strokeWidth="12"
                    strokeDasharray={len + " " + (100 - len)}
                    strokeDashoffset={-offset}
                    opacity={current && current.title !== title ? 0.25 : 1}
                    onClick={() => select(focus === title ? "" : title)}
                  />
                );
              })}
            </svg>
            <span>
              <small>{current?.title || (income ? "الداخل" : "الخارج")}</small>
              <Money n={current?.n ?? total} />
            </span>
          </div>
          <div className="ring-legend">
            {list.map(({ title, n }, i) => (
              <button
                key={title}
                aria-pressed={focus === title}
                onClick={() => select(focus === title ? "" : title)}
              >
                <i style={{ background: colors[i % colors.length] }} />
                {title}
                <small>{+((n * 100) / total).toFixed(1)}%</small>
                <Money n={n} />
                <ChevronLeft />
              </button>
            ))}
          </div>
          {current && <Statement flows={current.flows} />}
        </>
      )}
    </section>
  );
}
function Private() {
  return (
    <div className="plot-empty">
      <EyeOff />
      المبالغ مخفية
    </div>
  );
}
export function Analytics({ r, prev }: { r: Report; prev: Report }) {
  const { hidden } = useApp();
  const [line, switchChart] = useState(false);
  return (
    <div className="insights">
      <div className="kpis">
        {totals.map(([key, title, Icon]) => {
          const n = r[key],
            old = prev[key];
          return (
            <div key={key} className={"kpi " + key}>
              <span>
                <Icon />
                {title}
              </span>
              {n === null ? <b>تكاليف ناقصة</b> : <Money n={n} />}
              {old !== null && n !== null && (
                <small>
                  التغيّر <Money signed n={n - old} />
                </small>
              )}
            </div>
          );
        })}
      </div>
      <div className="plots">
        <section className="surface period-plot">
          <div className="plot-title">
            <h2>
              <ChartNoAxesCombined />
              {line ? "رصيد الصندوق" : "مقارنة الأداء"}
            </h2>
            <div className="chart-switch">
              <button
                aria-pressed={!line}
                aria-label="مقارنة الأداء"
                onClick={() => switchChart(false)}
              >
                <ChartColumn />
              </button>
              <button
                aria-pressed={line}
                aria-label="تتبّع الرصيد"
                onClick={() => switchChart(true)}
              >
                <ChartSpline />
              </button>
            </div>
          </div>
          {hidden ? (
            <Private />
          ) : line ? (
            <BalanceLine r={r} />
          ) : (
            <Columns r={r} prev={prev} />
          )}
        </section>
        <Distribution r={r} />
      </div>
    </div>
  );
}
