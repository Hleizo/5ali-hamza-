import { BellRing, ChevronLeft, CalendarDays, ListChecks } from "lucide-react";
import React, { useState, useEffect } from "react";
import {
  useApp,
  useFilter,
  Field,
  Link,
  Money,
  Primary,
  Row,
  Tabs,
  Heading,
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
export function Alerts({ clock }: { clock: string }) {
  const { b, l, w, go, save, route } = useApp(),
    [show, set] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => set(true), 2500);
    return () => clearTimeout(t);
  }, [clock && "active"]);
  if (!show || !b.profile.alerts || route.page === "manager") return null;
  const key = (t: Task) => t.id + t.date + t.time + t.lead;
  const due = agenda(b, l, w).filter(
    (t) =>
      !t.done &&
      +stamp(t) - Number(t.lead) * 60000 <= Date.now() &&
      !b.seen.includes(key(t)),
  );
  if (!due.length) return null;
  if (route.page === "home" || !["accounts", "more"].includes(route.page))
    return (
      <span role="status" className="sr-only">
        {due.length} تنبيهات · {due[0].title}
      </span>
    );
  return (
    <aside className="alertline" role="status">
      {due.length} تذكير · {due[0].title}
      <div className="actions">
        <Link on={() => go("manager")}>عرض يومي</Link>
        <Link
          on={() =>
            void save((copy) => copy.seen.push(...due.map(key)), {
              action: "قراءة التنبيهات",
            })
          }
        >
          إغلاق
        </Link>
      </div>
    </aside>
  );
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
export function Planner() {
  const { b, l, route, w, go } = useApp(),
    [tab, set] = useFilter("tab", "اليوم"),
    [day, date] = useFilter("day", today());
  const tasks = agenda(b, l, w);
  if (route.page === "task")
    return <Editor task={by(agenda(b, l, ""), route.id || "")} />;
  const list = tasks.filter((t) =>
    tab === "القادم"
      ? t.date > today()
      : tab === "اليوم"
        ? t.date === today()
        : t.date === day,
  );
  const timed = list.filter((t) => t.time && (tab !== "اليوم" || !late(t))),
    current = now().slice(11, 16);
  const draw = (t: Task) => (
    <button
      key={t.id}
      className="agenda"
      onClick={() => go("task", { id: t.id, w: t.w })}
    >
      <bdi>
        {tab === "اليوم" ? "" : t.date.slice(5) + " "}
        {t.time || "—"}
      </bdi>
      <span className={t.done ? "line-through quiet" : ""}>
        {t.title}
        <small>{t.done ? "مكتمل" : t.type + " · " + t.priority}</small>
      </span>
    </button>
  );
  const overdue = tasks.filter(late);
  return (
    <>
      <Tabs v={tab} set={set} items={["اليوم", "القادم", "التقويم"]} />
      <Reminder />
      <div className="actions plan-actions">
        {["موعد", "مهمة"].map((k) => (
          <Link
            key={k}
            on={() =>
              go("task", {
                kind: k,
                date: tab === "التقويم" ? day : today(),
                w,
              })
            }
          >
            {k === "موعد" ? <CalendarDays /> : <ListChecks />}+ {k}
          </Link>
        ))}
      </div>
      {tab === "التقويم" && (
        <>
          <Field
            label="اختر اليوم"
            type="date"
            v={day}
            set={(x) => x && date(x)}
          />
          <div
            className="calendar-grid grid grid-cols-7 text-center"
            key={month(day)}
          >
            {["ح", "ن", "ث", "ر", "خ", "ج", "س"].map((x) => (
              <span key={x}>{x}</span>
            ))}
            {Array.from(
              { length: new Date(month(day) + "T12:00").getDay() },
              (_, i) => (
                <span key={i} />
              ),
            )}
            {Array.from({ length: Number(end(day).slice(-2)) }, (_, i) => {
              const x = shift(month(day), i);
              return (
                <button
                  key={x}
                  className={
                    day === x
                      ? "green underline font-semibold"
                      : tasks.some((t) => t.date === x)
                        ? "amber font-semibold"
                        : ""
                  }
                  onClick={() => date(x)}
                >
                  {i + 1}
                </button>
              );
            })}
          </div>
        </>
      )}
      {tab === "اليوم" && overdue.length > 0 && (
        <>
          <h3 className="red">متأخر</h3>
          {overdue.map(draw)}
        </>
      )}
      <Heading>{tab === "التقويم" ? day : tab}</Heading>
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
      {list.some((t) => !t.time) && (
        <>
          <h3>بدون وقت</h3>
          {list
            .filter((t) => !t.time && (tab !== "اليوم" || !late(t)))
            .map(draw)}
        </>
      )}
      <p className="quiet">التنبيهات داخل التطبيق بتظهر لما يكون مفتوح.</p>
    </>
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
