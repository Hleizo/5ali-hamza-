import { Book, Task, by, now, today, shift, scope, uid } from "./model";
import { Ledger, customer, due } from "./accounting";
export const newTask = (): Task => ({
  id: uid(),
  title: "",
  date: today(),
  time: "",
  type: "موعد",
  priority: "عادية",
  notes: "",
  lead: "",
  repeat: "",
  w: "",
  contact: "",
  invoice: "",
  done: false,
  estimate: 0,
});
export function agenda(b: Book, l: Ledger, w: string) {
  const tasks = b.tasks
    .filter(scope(w))
    .filter((t) => !t.invoice || l.debts.get(t.invoice)?.left);
  const records = tasks.slice();
  for (const d of l.debts.values()) {
    const date = due(d),
      e = d.e;
    if (!date || !scope(w)(e) || tasks.some((t) => t.invoice === e.id))
      continue;
    const type = customer(e) ? "تحصيل" : "دفع";
    records.push({
      ...newTask(),
      id: "due-" + e.id,
      invoice: e.id,
      w: e.w,
      contact: e.contact,
      date,
      type,
      title:
        (customer(e) ? "تحصيل من " : "دفع إلى ") +
        (by(b.contacts, e.contact)?.name || e.category),
    });
  }
  return records.sort((a, b) =>
    (a.date + (a.time || "25")).localeCompare(b.date + (b.time || "25")),
  );
}
export const late = (t: Task) =>
  !t.done &&
  (t.date < today() ||
    (!!t.time && t.date + " " + t.time < now().slice(0, 16)));
export const stamp = (t: Task) =>
  new Date(t.date + "T" + (t.time || "09:00") + ":00+03:00");
export function complete(b: Book, t: Task) {
  const next = { ...t, done: !t.done };
  b.tasks = b.tasks.filter((x) => x.id !== t.id).concat(next);
  if (next.done && t.repeat) {
    const date =
      t.repeat === "شهري"
        ? shift(t.date, 0, 1)
        : shift(t.date, t.repeat === "أسبوعي" ? 7 : 1);
    if (
      !b.tasks.some(
        (x) => x.title === t.title && x.date === date && x.w === t.w,
      )
    )
      b.tasks.push({ ...t, id: uid(), date });
  }
}
export function calendar(t: Task) {
  const fmt = (d: Date) =>
    d.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
  const safe = (s: string) =>
    s.replace(/[\\,;]/g, "\\$&").replace(/\r?\n/g, "\\n");
  return new Blob(
    [
      [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//Daftari//AR",
        "BEGIN:VEVENT",
        "UID:" + t.id + "@daftari",
        "DTSTAMP:" + fmt(new Date()),
        "SUMMARY:" + safe(t.title),
        "DESCRIPTION:" + safe(t.notes),
        "DTSTART:" + fmt(stamp(t)),
        "DTEND:" + fmt(new Date(+stamp(t) + 1800000)),
        ...(t.repeat
          ? [
              "RRULE:FREQ=" +
                { يومي: "DAILY", أسبوعي: "WEEKLY", شهري: "MONTHLY" }[t.repeat],
            ]
          : []),
        ...(t.lead
          ? [
              "BEGIN:VALARM",
              "ACTION:DISPLAY",
              "DESCRIPTION:" + safe(t.title),
              "TRIGGER:-PT" + t.lead + "M",
              "END:VALARM",
            ]
          : []),
        "END:VEVENT",
        "END:VCALENDAR",
        "",
      ].join("\r\n"),
    ],
    { type: "text/calendar" },
  );
}
export const timeText = (t: Task, ar: boolean) =>
  t.time
    ? stamp(t)
        .toLocaleTimeString(ar ? "ar-JO-u-nu-arab" : "ar-JO-u-nu-latn", {
          hour: "numeric",
          minute: t.time.endsWith(":00") ? undefined : "2-digit",
          timeZone: "Asia/Amman",
          hour12: true,
        })
        .replace(" ص", " صباحاً")
        .replace(" م", " مساءً")
    : "بدون وقت";
