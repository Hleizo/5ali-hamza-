import {
  BellRing,
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  ListChecks,
  X,
  CalendarPlus,
  CalendarCheck2,
  ArrowLeft,
} from "lucide-react";
import { createPortal } from "react-dom";
import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  useApp,
  useFilter,
  Field,
  Link,
  Money,
  Primary,
  Row,
  Tabs,
  options,
  Empty,
  useDraft,
} from "./ui";
import {
  agenda,
  calendar,
  complete,
  newTask,
  late,
  timeText,
  stamp,
} from "./reminders";
import {
  Task,
  by,
  today,
  shift,
  month,
  end,
  active,
  scope,
  fils,
  value,
  now,
} from "./model";
import { customer } from "./accounting";
import { download } from "./files";
const alertKey = (t: Task) => t.id + t.date + t.time + t.lead;
export function Alerts({ modal }: { modal: string }) {
  const { b, l, w, save, go, pending } = useApp();
  const announced = useRef(new Set<string>());
  const [batch, show] = useState<string[]>([]);
  const [held, hold] = useState(false);
  const [portal, attach] = useState<Element | null>(null);
  const schedule = useMemo(() => {
    const seen = new Set(b.seen);
    return b.profile.alerts
      ? agenda(b, l, w)
          .filter((t) => !t.done && !seen.has(alertKey(t)))
          .map((task) => ({
            task,
            key: alertKey(task),
            at: +stamp(task) - Number(task.lead) * 60000,
          }))
      : [];
  }, [b, l, w]);
  useEffect(() => {
    const id = requestAnimationFrame(() =>
      attach(modal ? document.querySelector("dialog[open]") : null),
    );
    return () => cancelAnimationFrame(id);
  }, [modal]);
  useEffect(() => {
    let timer: number;
    function check() {
      window.clearTimeout(timer);
      if (document.hidden) return;
      const now = Date.now();
      let next = Infinity;
      const fresh: string[] = [];
      for (const { key, at } of schedule) {
        if (announced.current.has(key)) continue;
        if (at <= now) {
          fresh.push(key);
          announced.current.add(key);
        } else next = Math.min(next, at - now);
      }
      if (fresh.length) {
        hold(false);
        show((prior) => [
          ...fresh,
          ...prior.filter((key) => schedule.some((item) => item.key === key)),
        ]);
      }
      if (Number.isFinite(next))
        timer = window.setTimeout(check, Math.min(next, 86400000));
    }
    timer = window.setTimeout(check, 1200);
    document.addEventListener("visibilitychange", check);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [schedule]);
  useEffect(() => {
    if (!batch.length || held) return;
    const timer = setTimeout(() => show([]), 5600);
    return () => clearTimeout(timer);
  }, [held, batch]);
  const due = schedule.filter((row) => batch.includes(row.key));
  const task = due[0]?.task;
  if (!task) return null;
  const notice = (
    <aside
      role="status"
      className="due-notice"
      key={batch[0]}
      onFocus={() => hold(true)}
      onBlur={() => hold(false)}
      onPointerEnter={(e) => {
        if (e.pointerType === "mouse") hold(true);
      }}
      onPointerLeave={() => hold(false)}
    >
      <div className="notice-bell">
        <BellRing />
      </div>
      <div className="notice-copy">
        <small>
          {due.length > 1 ? due.length + " تذكيرات" : "تذكير"} ·{" "}
          {task.date === today() ? "اليوم" : task.date}{" "}
          {task.time && timeText(task, b.profile.arabic)}
        </small>
        <strong>{task.title}</strong>
        <button
          type="button"
          onClick={() => {
            show([]);
            go(
              "manager",
              task.date === today() || due.length > 1
                ? {}
                : { date: task.date, tab: "التقويم" },
            );
          }}
        >
          عرض يومي <ArrowLeft />
        </button>
      </div>
      <button
        disabled={pending}
        aria-label="إغلاق التذكير"
        onClick={() =>
          void save(
            (copy) => copy.seen.push(...due.map((t) => t.key)),
            { action: "قراءة التنبيهات" },
            undefined,
            false,
            true,
          )
        }
      >
        <X />
      </button>
    </aside>
  );
  return portal && modal ? createPortal(notice, portal) : notice;
}

export function Reminder() {
  const { b, l, w, go } = useApp(),
    t = agenda(b, l, w).find((t) => !t.done);
  if (!t) return null;
  return (
    <button
      className="reminder"
      onClick={() => go("task", { id: t.id, w: t.w })}
    >
      <span className="bell">
        <BellRing />
      </span>
      <span className="reminder-body">
        <small className={late(t) ? "red" : "green"}>
          {late(t) ? "متأخر · " : ""}
          {t.date === today()
            ? "اليوم"
            : t.date === shift(today(), 1)
              ? "بكرا"
              : t.date}
          {t.time ? "، " + timeText(t, b.profile.arabic) : ""}
        </small>
        {t.title}
      </span>
      <ChevronLeft />
    </button>
  );
}
const monthLabel = new Intl.DateTimeFormat("ar-JO-u-nu-latn", {
  year: "numeric",
  month: "long",
  timeZone: "UTC",
});
const dayLabel = new Intl.DateTimeFormat("ar-JO-u-nu-latn", {
  day: "numeric",
  weekday: "long",
  month: "long",
  timeZone: "UTC",
});
const labelDate = (d: string, fmt = dayLabel) =>
  fmt.format(new Date(d + "T12:00Z"));
function MonthGrid({
  day,
  tasks,
  select,
}: {
  day: string;
  tasks: Task[];
  select: (day: string) => void;
}) {
  const start = month(day),
    offset = new Date(start + "T12:00Z").getUTCDay();
  const length = Math.ceil((offset + Number(end(day).slice(-2))) / 7) * 7;
  const markers = new Map<string, Set<string>>();
  for (const t of tasks) {
    const dots = markers.get(t.date) ?? new Set<string>();
    dots.add(t.done ? "done" : late(t) ? "overdue" : "planned");
    markers.set(t.date, dots);
  }
  const swipe = useRef<[number, number] | null>(null);
  return (
    <section className="month-card surface" aria-label="تقويم المواعيد">
      <div className="month-top">
        <button
          aria-label="الشهر السابق"
          onClick={() => select(shift(day, 0, -1))}
        >
          <ChevronRight />
        </button>
        <label>
          <CalendarDays />
          <b aria-live="polite">{labelDate(day, monthLabel)}</b>
          <input
            aria-label="اختر اليوم"
            type="date"
            value={day}
            onChange={(e) => e.target.value && select(e.target.value)}
          />
        </label>
        <button
          aria-label="الشهر التالي"
          onClick={() => select(shift(day, 0, 1))}
        >
          <ChevronLeft />
        </button>
      </div>
      <div
        className="month-days"
        key={start}
        onTouchStart={(e) => {
          const p = e.touches[0];
          swipe.current =
            e.touches.length === 1 ? [p.clientX, p.clientY] : null;
        }}
        onTouchEnd={(e) => {
          const p = e.changedTouches[0],
            s = swipe.current;
          swipe.current = null;
          if (!s) return;
          const dx = p.clientX - s[0];
          if (Math.abs(dx) > Math.max(52, Math.abs(p.clientY - s[1]) * 1.6))
            select(shift(day, 0, dx > 0 ? 1 : -1));
        }}
      >
        {[
          "الأحد",
          "الإثنين",
          "الثلاثاء",
          "الأربعاء",
          "الخميس",
          "الجمعة",
          "السبت",
        ].map((d) => (
          <small key={d}>{d}</small>
        ))}
        {Array.from({ length }, (_, i) => {
          const d = shift(start, i - offset),
            dots = markers.get(d);
          return (
            <button
              key={d}
              aria-label={d}
              aria-current={d === today() ? "date" : undefined}
              aria-pressed={day === d}
              className={month(d) === start ? "" : "adjacent"}
              onClick={() => select(d)}
            >
              <span>{Number(d.slice(-2))}</span>
              <i>
                {dots && Array.from(dots, (k) => <i key={k} className={k} />)}
              </i>
            </button>
          );
        })}
      </div>
      <div className="calendar-key">
        <span>
          <i className="planned" />
          مجدول
        </span>
        <span>
          <i className="overdue" />
          متأخر
        </span>
        <span>
          <i className="done" />
          مكتمل
        </span>
        <button onClick={() => select(today())}>العودة لليوم</button>
      </div>
    </section>
  );
}
export function Planner() {
  const { b, l, route, w, go } = useApp(),
    [tab, set] = useFilter("tab", route.tab || "اليوم"),
    [day, date] = useFilter("day", route.date || today());
  if (route.page === "task")
    return <Editor task={by(agenda(b, l, ""), route.id || "")} />;
  const tasks = agenda(b, l, w),
    focus = tab === "التقويم" ? day : today();
  const list = tasks.filter((t) =>
    tab === "القادم" ? t.date > today() : t.date === focus,
  );
  const timed = list.filter((t) => t.time && (tab !== "اليوم" || !late(t))),
    current = now().slice(11, 16);
  const draw = (t: Task) => (
    <button
      key={t.id}
      className={"agenda " + (late(t) ? "past" : t.done ? "finished" : "")}
      onClick={() => go("task", { id: t.id, w: t.w })}
    >
      <bdi>
        {(tab === "القادم" || t.date !== focus) && (
          <small>{t.date.slice(5)}</small>
        )}
        {t.time || "—"}
      </bdi>
      <span className={t.done ? "line-through quiet" : ""}>
        {t.title}
        <small>{t.done ? "مكتمل" : t.type + " · " + t.priority}</small>
      </span>
      <ChevronLeft />
    </button>
  );
  const overdue = tasks.filter(late);
  return (
    <div className="planner">
      <div>
        <MonthGrid
          day={focus}
          tasks={tasks}
          select={(x) => {
            date(x);
            set("التقويم");
          }}
        />
        <div className="actions plan-actions">
          {["موعد", "مهمة"].map((k) => (
            <Link key={k} on={() => go("task", { kind: k, date: focus, w })}>
              {k === "موعد" ? <CalendarPlus /> : <ListChecks />}+ {k}
            </Link>
          ))}
        </div>
      </div>
      <div className="day-pane">
        <Tabs v={tab} set={set} items={["اليوم", "القادم", "التقويم"]} />
        {tab !== "التقويم" && <Reminder />}
        <section className="surface day-list" key={tab + focus}>
          <h2>
            <CalendarCheck2 />
            {tab === "القادم" ? "المواعيد القادمة" : labelDate(focus)}
          </h2>
          {tab === "اليوم" && overdue.length > 0 && (
            <>
              <h3 className="red">متأخر · {overdue.length}</h3>
              {overdue.map(draw)}
            </>
          )}
          {tab === "اليوم" ? (
            <>
              {timed.filter((t) => t.time < current).map(draw)}
              <div className="time-rule">الآن · {current}</div>
              {timed.filter((t) => t.time >= current).map(draw)}
            </>
          ) : (
            timed.map(draw)
          )}
          {!list.length && <Empty>ما في مواعيد</Empty>}
          {list.some((t) => !t.time && (tab !== "اليوم" || !late(t))) && (
            <>
              <h3>بدون وقت</h3>
              {list
                .filter((t) => !t.time && (tab !== "اليوم" || !late(t)))
                .map(draw)}
            </>
          )}
        </section>
        <p className="quiet">التنبيهات داخل التطبيق بتظهر لما يكون مفتوح.</p>
      </div>
    </div>
  );
}
function Editor({ task }: { task?: Task }) {
  const { route, b, l, go, save, back, notify } = useApp(),
    [t, set] = useDraft<Task>(
      () =>
        task || {
          ...newTask(),
          type: route.kind || "موعد",
          date: route.date || today(),
          w: route.w || "",
          invoice: route.invoice || "",
          contact: route.contact || "",
        },
    );
  const [estimate, change] = useState(t.estimate ? value(t.estimate) : "");
  const d = l.debts.get(t.invoice);
  async function store(next: Task) {
    if (!next.title.trim() || !next.date) {
      notify("أدخل العنوان والتاريخ");
      return;
    }
    if (
      await save(
        (copy) => {
          const saved = { ...next, estimate: fils(estimate) };
          copy.tasks = copy.tasks
            .filter(
              (x) =>
                x.id !== next.id &&
                (!next.invoice || next.invoice !== x.invoice),
            )
            .concat(saved);
        },
        { action: "حفظ موعد", before: task, after: next },
      )
    )
      back();
  }
  return (
    <>
      {d && (
        <>
          <Row
            title={d.e.ref}
            end={<Money n={d.left} />}
            note="المتبقي على الفاتورة"
            on={() => go("detail", { id: t.invoice })}
          />
          <Link
            on={() =>
              go("entry", {
                kind: customer(d.e) ? "in" : "out",
                w: d.e.w,
                invoice: d.e.id,
                contact: d.e.contact,
              })
            }
          >
            {customer(d.e) ? "تسجيل قبض" : "تسجيل دفع"}
          </Link>
        </>
      )}
      {task && (
        <div className="actions">
          <Link
            on={async () => {
              if (
                await save((copy) => complete(copy, task), {
                  action: "تغيير حالة المهمة",
                  before: task,
                  after: !task.done,
                })
              )
                back();
            }}
          >
            {task.done ? "إعادة فتح" : "إتمام"}
          </Link>
          <Link
            on={() =>
              store({
                ...t,
                date: shift(t.date < today() ? today() : t.date, 1),
                done: false,
              })
            }
          >
            تأجيل يوم
          </Link>
          <Link
            on={() => {
              const s = new Date(Date.now() + 900000).toLocaleString("sv-SE", {
                timeZone: "Asia/Amman",
              });
              void store({
                ...t,
                date: s.slice(0, 10),
                time: s.slice(11, 16),
                lead: "",
                done: false,
              });
            }}
          >
            غفوة 15 دقيقة
          </Link>
          <Link on={() => download(calendar(t), "daftari.ics")}>
            تنزيل للتقويم
          </Link>
        </div>
      )}
      <Field label="العنوان" v={t.title} set={(title) => set({ title })} />
      <Field
        label="النوع"
        v={t.type}
        options={[
          "موعد",
          "مهمة",
          "متابعة اتصال",
          "تسليم",
          "دفع",
          "تحصيل",
          "شخصي",
          "مصروف",
        ]}
        set={(type) => set({ type })}
      />
      <div className="pair">
        <Field
          type="date"
          label="التاريخ"
          v={t.date}
          set={(date) => set({ date })}
        />
        <Field
          type="time"
          label="الوقت"
          v={t.time}
          set={(time) => set({ time })}
        />
      </div>
      <div className="pair">
        <Field
          label="الأولوية"
          options={["عادية", "عالية", "منخفضة"]}
          v={t.priority}
          set={(priority) => set({ priority })}
        />
        <Field
          label="التكرار"
          options={[["", "مرة واحدة"], "يومي", "أسبوعي", "شهري"]}
          v={t.repeat}
          set={(repeat) => set({ repeat })}
        />
      </div>
      <Field
        label="التنبيه"
        options={[
          ["", "بنفس الموعد"],
          ["15", "قبل ربع ساعة"],
          ["60", "قبل ساعة"],
          ["1440", "قبل يوم"],
        ]}
        v={t.lead}
        set={(lead) => set({ lead })}
      />
      <Field
        label="المستودع"
        v={t.w}
        options={options(active(b.warehouses), "بدون ربط")}
        set={(w) => set({ w, invoice: "" })}
      />
      <Field
        label="الشركة"
        v={t.contact}
        options={options(active(b.contacts), "بدون ربط")}
        set={(contact) => set({ contact, invoice: "" })}
      />
      <Field
        label="الفاتورة"
        v={t.invoice}
        options={options(
          [...l.debts.values()]
            .filter(
              (x) =>
                x.left &&
                scope(t.w)(x.e) &&
                (!t.contact || t.contact === x.e.contact),
            )
            .map((x) => ({ id: x.e.id, name: x.e.ref })),
          "بدون ربط",
        )}
        set={(invoice) => {
          const e = l.debts.get(invoice)?.e;
          set({ invoice, w: e?.w || t.w, contact: e?.contact || t.contact });
        }}
      />
      {!t.invoice && (
        <Field
          label="مصروف متوقع غير مسجل"
          type="decimal"
          v={estimate}
          set={change}
        />
      )}
      <Field
        type="area"
        label="ملاحظات"
        v={t.notes}
        set={(notes) => set({ notes })}
      />
      <Primary sticky on={() => store(t)}>
        حفظ الموعد
      </Primary>
    </>
  );
}
