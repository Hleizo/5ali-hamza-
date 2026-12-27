import {
  Book,
  Entry,
  Task,
  Product,
  Company,
  digits,
  sum,
  scope,
  month,
  today,
  end,
  shift,
} from "./model";
import { Ledger, customer, report, projection } from "./accounting";
import { agenda } from "./reminders";
export const examples = [
  "كم معي بالصندوق اليوم؟",
  "مين عليه مصاري إلنا وقديش؟",
  "كم ضايل علينا لشركة النور؟",
  "وين راحت مصاري هالشهر مقارنة بالشهر الماضي؟",
  "إذا دفعت كل اللي عليّ لنهاية الشهر كم بضل معي؟",
  "شو عندي مواعيد بكرا؟",
  "فرجيني فواتير مستودع سحاب اللي لسه ما اندفعت",
];
export const normalize = (s: string) =>
  digits(s)
    .toLowerCase()
    .replace(/[ً-ٟـ]/g, "")
    .replace(/[إأآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .trim();
export function query(
  b: Book,
  l: Ledger,
  w: string,
  question: string,
  choice = "",
) {
  const q = normalize(question),
    dates = q.match(/\d{4}-\d\d-\d\d/g);
  let places = b.warehouses.filter(
    (t) =>
      q.includes(normalize(t.name)) ||
      normalize(t.name)
        .split(" ")
        .slice(1)
        .some((s) => s.length > 2 && q.includes(s)),
  );
  let people = b.contacts.filter((c) =>
    [c.name, c.company].some(
      (s) => s && q.includes(normalize(s).replace(/^(شركه|مؤسسه) /, "")),
    ),
  );
  if (people.some((p) => p.name === choice))
    people = people.filter((p) => p.name === choice);
  if (places.some((p) => p.name === choice))
    places = places.filter((p) => p.name === choice);
  let a = month(),
    z = end();
  if (dates) {
    a = dates[0];
    z = dates[1] || a;
  } else if (/بكر|غد/.test(q)) a = z = shift(today(), 1);
  else if (/اليوم/.test(q)) a = z = today();
  else if (/امبارح|مبارح|امس/.test(q)) a = z = shift(today(), -1);
  else if (/الماضي|الماضى/.test(q) && !/مقارن|هالشهر/.test(q)) {
    a = shift(a, 0, -1);
    z = shift(month(), -1);
  }
  if (places.length === 1) w = places[0]!.id;
  const r = report(b, l, w, a, z),
    c = people[0],
    match = (e: Entry) => !c || e.contact === c.id;
  const result = {
    w,
    a,
    z,
    outstanding: false,
    title: "",
    figures: [] as [string, number][],
    entries: [] as Entry[],
    tasks: [] as Task[],
    products: [] as Product[],
    contacts: [] as Company[],
    choices: [] as string[],
    unsupported: false,
    files: [] as Book["files"],
  };
  function total(label: string, n: number) {
    result.figures.push([label, n]);
  }
  const ds = r.debts.filter((d) => match(d.e));
  const debts = (receivable: boolean) =>
    ds.filter((d) => customer(d.e) === receivable);
  if (places.length > 1 || people.length > 1) {
    result.title = "أي جهة تقصد؟";
    result.choices = (places.length > 1 ? places : people).map((x) => x.name);
    return result;
  }
  if (/لشركه|لمؤسسه/.test(q) && !c) {
    result.title = "ما لقيت الجهة المطلوبة";
    return result;
  }
  if (/بضل|بضللي|بعد السداد|اذا دفعت|لو سددت|المتاح/.test(q)) {
    const p = projection(r, z);
    total("المتاح بعد سداد المستحقات", p.base);
    result.entries = [...new Set(p.obligations.map((i) => i.e))];
  } else if (/موعد|مواعيد|مهام|مهمه|شو عندي/.test(q)) {
    result.title = "جدول المواعيد";
    result.tasks = agenda(b, l, w).filter(
      (t) =>
        !t.done && t.date >= a && t.date <= z && (!c || t.contact === c.id),
    );
  } else if (/فواتير|فاتوره/.test(q)) {
    result.title = "الفواتير";
    result.outstanding = /اندفعت|غير مدفوع|لسه|مستحق/.test(q);
    result.entries = result.outstanding
      ? ds.map((d) => d.e).filter((e) => e.kind === "sale" || e.kind === "buy")
      : r.entries.filter((e) => match(e) && ["sale", "buy"].includes(e.kind));
  } else if (/علينا|علي |للمورد|النا|عليه|ذمم|ديون/.test(q)) {
    result.outstanding = true;
    const ar = !/علينا|علي |للمورد/.test(q),
      list = debts(ar);
    total(
      (ar ? "إلنا" : "علينا") + (c ? " · " + c.name : ""),
      sum(list, (d) => d.left),
    );
    result.entries = list.map((d) => d.e);
  } else if (/مصاري|مصاريف|صرف|راحت|دفعت/.test(q)) {
    total("مصاريف الفترة", r.expenses);
    r.categories.forEach((t) => total(t.name, t.amount));
    total(
      "الشهر السابق",
      report(b, l, w, shift(month(a), 0, -1), shift(month(a), -1)).expenses,
    );
    result.entries = r.entries.filter((e) => e.kind === "expense");
  } else if (/صندوق|معي|رصيد/.test(q)) {
    total(
      z < today() ? "رصيد نهاية الفترة" : "رصيد الصندوق الآن",
      z < today() ? r.closing : r.current,
    );
    result.entries = [
      ...r.entries.filter((e) => e.kind === "open"),
      ...r.flows.map((x) => x.e),
    ];
  } else if (/ربح|مبيعات|مشتريات|حركات|الحركه/.test(q)) {
    result.entries = r.entries.filter(match);
    if (/ربح/.test(q) && r.profit === null) result.title = "تكاليف ناقصة";
    else
      total(
        "نتيجة الفترة",
        q.includes("ربح")
          ? r.profit!
          : q.includes("مبيعات")
            ? r.sales
            : q.includes("مشتريات")
              ? r.purchases
              : r.net,
      );
  } else if (/مخزون|صنف|بضاعه/.test(q)) {
    result.title = "المخزون";
    result.products = b.products.filter(scope(w));
  } else if (people.length || q.includes("شركات")) {
    result.contacts = people.length ? people : b.contacts;
    result.title = "الشركات";
  } else {
    result.files = b.files.filter(
      (f) =>
        normalize(f.text).includes(q) &&
        (!w ||
          f.w === w ||
          b.entries.some((e) => e.file === f.id && e.w === w)),
    );
    result.unsupported = !result.files.length;
    result.title = result.unsupported
      ? "جرّب سؤالاً من القائمة"
      : "النصوص المحفوظة";
  }
  return result;
}
