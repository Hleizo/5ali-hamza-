import React, { useEffect, useRef, useState } from "react";
import {
  Book,
  Entry,
  Line,
  Kind,
  blank,
  blankLine,
  by,
  active,
  scope,
  dec,
  fils,
  format,
  kinds,
  newCompany,
  number,
  shift,
  sum,
  today,
  uid,
  value,
  split,
  digits,
} from "./model";
import {
  bill,
  customer,
  check,
  isInvoice,
  isReturn,
  ledger,
  postEntry,
  totals,
  itemTotal,
  validate,
} from "./accounting";
import {
  useApp,
  useDraft,
  Row,
  Link,
  Money,
  Primary,
  Toggle,
  Field,
  Heading,
  Tabs,
  options,
  wh,
  validMessage,
} from "./ui";
import { Attachment, Upload } from "./files";
import { Impact } from "./Finance";
import { newTask } from "./reminders";
import { extract } from "./parse";
const safe = (f: () => number) => {
  try {
    return f();
  } catch {
    return 0;
  }
};
export function EntryForm() {
  const { route, b, w, l, save, go, dirty, reviewBack } = useApp(),
    k = route.kind as Kind,
    old = by(b.entries, route.id || ""),
    base = by(b.entries, route.invoice || ""),
    correct = !!old && !old.draft;
  const imported = by(b.files, route.file || ""),
    guess = extract(imported?.text || "");
  const [e, set] = useDraft<Entry>(() => {
    const id = route.w ?? w,
      source = by(b.contacts, route.contact || "");
    const data = blank(k, id, number(b, k));
    if (old) return { ...old, alloc: old.alloc.slice() };
    data.account = active(b.accounts).find((a) => a.w === id)?.id || "";
    data.contact =
      route.contact ||
      b.contacts.find((c) => guess.company && guess.company.includes(c.name))
        ?.id ||
      "";
    data.tax = ["sale", "buy"].includes(k) ? b.profile.tax : "";
    data.file = route.file || "";
    if (imported) {
      data.external = guess.ref;
      data.date = guess.date || today();
      data.tax = guess.tax || data.tax;
    }
    if (source?.terms)
      data.due = shift(today(), Number(digits(source.terms)) || 0);
    if (isReturn(data) && base) {
      data.parent = base.id;
      data.tax = base.tax;
      data.lines = base.lines;
      data.discount = base.discount;
    } else if (isInvoice(data))
      data.lines = guess.lines.length ? guess.lines : [blankLine()];
    if (k === "move" || k === "stock")
      data.lines = [{ ...blankLine(), price: "0" }];
    return data;
  });
  const invoice = isInvoice(e),
    ret = isReturn(e),
    payment = k === "in" || k === "out",
    expense = k === "expense",
    stock = k === "stock" || k === "move",
    items = invoice || stock,
    canPay = (invoice && !ret) || expense,
    allocation = payment ? l.debts : new Map<string, never>();
  const [mode, modeSet] = useState(
    old?.installments.length
      ? "أقساط"
      : (expense && !old) || (old?.initial === old?.amount && old)
        ? "نقدي"
        : old?.initial
          ? "جزئي"
          : "آجل",
  );
  const [amount, change] = useState(
      old
        ? value(
            k === "count"
              ? ledger(b, old.date).cash.get(old.account) || 0
              : old.amount,
          )
        : guess.total,
    ),
    [paid, pay] = useState(old ? value(old.initial) : ""),
    [discount, disc] = useState(e.discount ? value(e.discount) : ""),
    [expanded, expand] = useState(0),
    [reason, why] = useState(""),
    [repeat, recur] = useState(""),
    [newName, addName] = useState(guess.company),
    [newId] = useState(uid),
    [target, destination] = useState(""),
    [checked, confirmMove] = useState(false);
  const [parts, part] = useState<Record<string, string>>(
    Object.fromEntries(old?.alloc.map((a) => [a.id, value(a.amount)]) || []),
  );
  const [plan, schedule] = useState(
    e.installments.map((i) => ({ date: i.date, amount: value(i.amount) })),
  );
  const [issue, error] = useState({ key: "", text: "" }),
    [review, show] = useState<{ next: Book; entry: Entry; raw: Entry }>(),
    position = useRef(0),
    [key] = useState(uid);
  const store = by(b.warehouses, e.w),
    accounts = active(b.accounts)
      .filter((a) => !a.w || a.w === e.w)
      .map((a) => ({ ...a, name: a.name + (!a.w ? " · مشترك" : "") }));
  const debts = [...allocation.values()]
    .filter(
      (d) =>
        d.e.w === e.w &&
        customer(d.e) === (k === "in") &&
        d.e.contact === e.contact,
    )
    .map((d) => ({
      ...d,
      left: d.left + (old?.alloc.find((x) => x.id === d.e.id)?.amount || 0),
    }))
    .filter(
      (d) => d.left && (!route.invoice || old || d.e.id === route.invoice),
    );
  const total = items
      ? safe(() => totals({ ...e, discount: fils(discount) }).total)
      : safe(() => fils(amount)),
    initial = canPay
      ? mode === "نقدي"
        ? total
        : mode === "آجل"
          ? 0
          : safe(() => fils(paid))
      : 0;
  const m =
    k === "count"
      ? (ledger(b, e.date).cash.get(e.account) || 0) - (old?.amount || 0)
      : 0;
  const setLine = (i: number, patch: Partial<Line>) =>
    set({ lines: e.lines.map((x, j) => (i === j ? { ...x, ...patch } : x)) });
  const issueFor = (key: string) => (issue.key === key ? issue.text : "");
  const remaining = sum(debts, (d) => d.left);
  function allocations() {
    let n = total;
    return debts
      .map((d) => {
        const amount = Object.values(parts).some(Boolean)
          ? safe(() => fils(parts[d.e.id] || ""))
          : Math.max(0, Math.min(n, d.left));
        n -= amount;
        return { id: d.e.id, amount };
      })
      .filter((a) => a.amount);
  }
  function fail(key: string, text: string) {
    error({ key, text });
    requestAnimationFrame(() => {
      const el =
        document.querySelector<HTMLElement>('[name="' + key + '"]') ||
        document.querySelector<HTMLElement>("[aria-invalid=true]") ||
        document.getElementById("issue");
      if (el) {
        el.closest("details")?.setAttribute("open", "");
        el.focus();
        el.scrollIntoView({ block: "center" });
      }
    });
  }
  function prepare(draft = false) {
    error({ key: "", text: "" });
    if (!e.w) return fail("المستودع", "اختر مستودعاً لهذه الحركة");
    if (
      !draft &&
      !items &&
      !safe(() => {
        fils(amount);
        return 1;
      })
    )
      return fail("المبلغ", "أدخل مبلغاً صحيحاً");
    if (
      !draft &&
      !items &&
      (!amount || (total <= 0 && !(k === "count" && total === 0)))
    )
      return fail("المبلغ", "أدخل مبلغاً صحيحاً أكبر من صفر");
    if (!draft && expense && !e.category.trim())
      return fail("التصنيف", "اختر تصنيف المصروف");
    if (
      !draft &&
      ((bill(e) && (!expense || initial < total)) || payment) &&
      !e.contact &&
      !newName.trim()
    )
      return fail("الشركة", "اختر الشركة أو أضف اسماً");
    if (!draft && payment && !debts.length)
      return fail("الشركة", "لا توجد ذمم مفتوحة لهذه الجهة");
    if (!draft && payment && total > remaining)
      return fail(
        "المبلغ",
        "المبلغ أكبر من المتبقي على الفاتورة · الحد الأقصى " +
          format(remaining),
      );
    if (!draft && items)
      for (const [i, x] of e.lines.entries()) {
        if (
          !x.name.trim() ||
          !x.unit.trim() ||
          safe(() => dec(x.qty).toNumber()) <= 0 ||
          !x.price ||
          safe(() => (dec(x.price).gte(0) ? 1 : 0)) === 0
        ) {
          expand(i);
          return fail(
            "line" + i,
            "أدخل اسم البند ووحدته وكمية موجبة وسعراً صحيحاً",
          );
        }
      }
    if (
      !draft &&
      canPay &&
      ["أقساط", "جزئي"].includes(mode) &&
      (!safe(() => {
        fils(paid);
        return 1;
      }) ||
        initial < 0 ||
        (mode === "جزئي" && !initial))
    )
      return fail("المدفوع", "أدخل مبلغاً صحيحاً للدفعة");
    if (
      !draft &&
      e.due &&
      e.due < e.date &&
      !["ar", "ap"].includes(k) &&
      mode !== "نقدي"
    )
      return fail("الاستحقاق", "تاريخ الاستحقاق يسبق الفاتورة");
    if (!draft && initial > total)
      return fail(
        "المدفوع",
        "المبلغ أكبر من المتبقي على الفاتورة · الحد الأقصى " + format(total),
      );
    if (!draft && k === "move" && !checked)
      return fail("confirm", "أكد توافق الصنف والوحدة");
    if (!draft && k === "count" && !e.notes.trim())
      return fail("ملاحظات", "وضّح سبب فرق الجرد");
    if (correct && !reason.trim())
      return fail("سبب التصحيح", "اكتب سبب التصحيح");
    if (!e.date || (!draft && e.date > today()))
      return fail("التاريخ", "اختر تاريخ اليوم أو يوماً سابقاً");
    try {
      const copy = structuredClone(b);
      const raw = {
        ...e,
        due: canPay && ["نقدي", "أقساط"].includes(mode) ? "" : e.due,
        amount: total - m,
        contact: e.contact,
        initial,
        discount: fils(discount),
        alloc: allocations(),
        draft,
        installments:
          mode === "أقساط"
            ? plan
                .map((p) => ({ date: p.date, amount: fils(p.amount) }))
                .sort((a, c) => a.date.localeCompare(c.date))
            : [],
      };
      if (mode === "أقساط" && !draft)
        check(plan.length && plan.every((p) => p.date), "أضف مواعيد الأقساط");
      if (!raw.contact && newName.trim()) {
        raw.contact = newId;
        copy.contacts.push({
          ...newCompany(),
          id: newId,
          name: newName.trim(),
        });
      }
      if (!draft && k === "move" && (!target || !e.dest))
        return fail("الصنف الوجهة", "اختر صنفاً متوافقاً في مستودع آخر");
      if (!draft && items && imported && guess.total)
        check(
          total === fils(guess.total) ||
            confirm("المجموع مختلف عن القراءة الآلية. هل تحققت من البنود؟"),
          "راجع مجموع الفاتورة",
        );
      if (!draft && payment) {
        for (const a of raw.alloc) {
          const d = debts.find((x) => x.e.id === a.id)!;
          if (a.amount > d.left)
            return fail(
              a.id,
              "المبلغ أكبر من المتبقي على الفاتورة · الحد الأقصى " +
                format(d.left),
            );
        }
      }
      const entry = postEntry(copy, raw, old?.id, reason);
      if (expense && repeat && !draft)
        copy.tasks.push({
          ...newTask(),
          title: "مصروف " + e.category,
          type: "مصروف",
          repeat,
          w: e.w,
          date:
            repeat === "شهري"
              ? shift(e.date, 0, 1)
              : shift(e.date, repeat === "يومي" ? 1 : 7),
          estimate: total,
        });
      validate(copy);
      if (draft) {
        void commit(copy, entry);
        return;
      }
      show({ next: copy, entry, raw });
      requestAnimationFrame(() => window.scrollTo(0, position.current));
    } catch (err) {
      fail("issue", validMessage(err));
    }
  }
  async function commit(next: Book, entry: Entry) {
    if (
      await save((copy) => Object.assign(copy, next), {
        key,
        action:
          (correct ? "تصحيح " : entry.draft ? "مسودة " : "تسجيل ") + kinds[k],
        before: old,
        after: entry,
        reason,
      })
    )
      go("success", { id: entry.id, kind: k }, true);
  }
  useEffect(() => {
    if (!review) return;
    reviewBack.current = () => {
      position.current = scrollY;
      show(undefined);
      requestAnimationFrame(() => window.scrollTo(0, 0));
    };
    return () => {
      reviewBack.current = null;
    };
  }, [review, reviewBack]);
  function edit(field: string) {
    position.current = scrollY;
    show(undefined);
    requestAnimationFrame(() => {
      const el = document.querySelector<HTMLElement>('[name="' + field + '"]');
      el?.closest("details")?.setAttribute("open", "");
      el?.focus();
      el?.scrollIntoView({ block: "center" });
    });
  }
  if (review) {
    const { entry: x, next } = review;
    return (
      <>
        <div className="progress-step review" aria-hidden="true" />
        <Heading>المراجعة</Heading>
        <Row
          title={by(next.contacts, x.contact)?.name || x.category || kinds[k]}
          note={x.date + " · " + x.ref}
          end={<Link on={() => edit("الشركة")}>تعديل</Link>}
        />
        <Row
          title={wh(b, x.w)}
          note={by(b.accounts, x.account)?.name}
          end={<Link on={() => edit("الحساب")}>تعديل</Link>}
        />
        {x.lines.map((v, i) => (
          <Row
            key={i}
            title={v.name}
            note={
              <>
                <bdi>{v.qty}</bdi> {v.unit} × <bdi>{v.price}</bdi>
              </>
            }
            end={<Money n={itemTotal(v)} />}
            on={() => {
              expand(i);
              edit("line" + i);
            }}
          />
        ))}
        {items && <Link on={() => edit("line" + expanded)}>تعديل البنود</Link>}
        {invoice && (
          <>
            <Row title="الخصم" end={<Money n={x.discount} />} />
            <Row title="الضريبة" end={<Money n={totals(x).tax} />} />
          </>
        )}
        <Row
          cls="final"
          title={k === "count" ? "فرق الجرد" : "المجموع"}
          end={<Money n={x.amount} />}
          on={() => edit(items ? "الخصم" : "المبلغ")}
        />
        {canPay && (
          <>
            <Row title="المدفوع" end={<Money n={x.initial} />} />
            <Row
              title="المتبقي"
              note={x.due}
              end={<Money n={x.amount - x.initial} />}
            />
          </>
        )}
        {x.alloc.map((a) => (
          <Row
            key={a.id}
            title={allocation.get(a.id)?.e.ref}
            end={<Money n={a.amount} />}
            note={
              <>
                المتبقي <Money n={ledger(next).debts.get(a.id)!.left} />
              </>
            }
          />
        ))}
        <Link on={() => edit(canPay ? "المدفوع" : "المبلغ")}>
          تعديل المبالغ والتفاصيل
        </Link>
        {x.kind === "move" && (
          <Row
            title="تسليم إلى"
            note={wh(b, by(b.products, x.dest)?.w || "")}
            end={by(b.products, x.dest)?.name}
          />
        )}
        {x.kind === "transfer" && (
          <Row title="إلى حساب" end={by(b.accounts, x.dest)?.name} />
        )}
        {x.installments.map((p, i) => (
          <Row
            key={i}
            title={"قسط " + (i + 1)}
            note={<bdi>{p.date}</bdi>}
            end={<Money n={p.amount} />}
          />
        ))}
        {x.notes && <p>{x.notes}</p>}
        {correct && (
          <>
            <Row title="قبل" end={<Money n={old!.amount} />} />
            <Row title="بعد" end={<Money n={x.amount} />} />
            <p>{reason}</p>
            <Impact next={next} />
          </>
        )}
        <Primary sticky on={() => commit(next, x)}>
          {correct
            ? "تأكيد التصحيح"
            : payment
              ? k === "in"
                ? "تسجيل القبض"
                : "تسجيل الدفع"
              : "تأكيد وحفظ"}
        </Primary>
      </>
    );
  }
  const accountField = (
    <Field
      label="الحساب"
      v={e.account}
      options={options(accounts)}
      set={(account) => set({ account })}
    />
  );
  const contactField = (
    <>
      <Field
        label="الشركة"
        v={e.contact}
        error={issueFor("الشركة")}
        options={options(
          active(b.contacts),
          payment ? "اختر الشركة" : "اختر أو أضف اسماً",
        )}
        set={(contact) => {
          const terms = by(b.contacts, contact)?.terms;
          set({
            contact,
            due: terms ? shift(e.date, Number(digits(terms)) || 0) : e.due,
          });
          part({});
          addName("");
        }}
      />
      {!e.contact && !payment && (
        <Field label="اسم جديد" v={newName} set={addName} />
      )}
    </>
  );
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        prepare();
      }}
      onChange={() => (dirty.current = true)}
    >
      <div className="progress-step" aria-hidden="true" />
      {imported && (
        <details>
          <summary className="amber">
            راجع القيم المقروءة والحقول الناقصة
          </summary>
          <Attachment id={imported.id} />
          <p>{imported.text}</p>
        </details>
      )}
      {!items && (
        <Field
          label={k === "count" ? "النقد الفعلي" : "المبلغ"}
          name="المبلغ"
          type="decimal"
          large
          placeholder="0.000"
          v={amount}
          set={change}
          error={issueFor("المبلغ")}
        />
      )}
      {!route.w && !old ? (
        <Field
          label="المستودع"
          v={e.w}
          options={options(active(b.warehouses))}
          set={(w) => {
            if (e.w && e.w !== w && !confirm("تغيير المستودع ومسح البنود؟"))
              return;
            set({
              w,
              account: b.accounts.find((x) => x.w === w)?.id || "",
              lines: items ? [blankLine()] : [],
              category: "",
            });
          }}
          error={issueFor("المستودع")}
        />
      ) : (
        <small>{wh(b, e.w)}</small>
      )}
      {expense && (
        <>
          <Field
            label="التصنيف"
            v={e.category}
            set={(category) => set({ category })}
            list="cats"
            error={issueFor("التصنيف")}
          />
          <datalist id="cats">
            {split(store?.categories || "").map((x) => (
              <option key={x}>{x}</option>
            ))}
          </datalist>
          <div className="actions">
            {split(store?.categories || "").map((x) => (
              <Link
                key={x}
                cls={x === e.category ? "chosen" : ""}
                on={() => set({ category: x })}
              >
                {x}
              </Link>
            ))}
          </div>
        </>
      )}
      {!items && accountField}
      {k === "transfer" && (
        <Field
          label="إلى حساب"
          v={e.dest}
          options={options(
            active(b.accounts).filter((a) => a.id !== e.account),
          )}
          set={(dest) => set({ dest })}
        />
      )}
      {k === "count" && (
        <>
          <Row title="الرصيد الدفتري" end={<Money n={m} />} />
          <Row title="الفرق" end={<Money n={total - m} />} />
        </>
      )}
      {(payment || invoice || k === "ar" || k === "ap") && contactField}
      {payment && (
        <>
          <Row title="الذمة المتبقية" end={<Money n={remaining} />} />
          {debts.map((d) => (
            <Field
              key={d.e.id}
              label={d.e.ref + " · " + format(d.left) + " د.أ"}
              name={d.e.id}
              type="decimal"
              v={parts[d.e.id] || ""}
              set={(s) => part({ ...parts, [d.e.id]: s })}
              placeholder={value(
                allocations().find((x) => x.id === d.e.id)?.amount || 0,
              )}
              error={issueFor(d.e.id)}
              hint={
                <>
                  بعد الدفعة{" "}
                  <Money
                    n={
                      d.left -
                      (allocations().find((x) => x.id === d.e.id)?.amount || 0)
                    }
                  />
                </>
              }
            />
          ))}
          <small>اترك التوزيع فارغاً لتسديد الأقدم أولاً.</small>
        </>
      )}
      {items && (
        <>
          <Heading>البنود</Heading>
          {e.lines.map((x, i) => (
            <section key={i}>
              <Row
                title={x.name || "بند " + (i + 1)}
                note={
                  <>
                    <bdi>{x.qty}</bdi> {x.unit} × <bdi>{x.price || "—"}</bdi>
                  </>
                }
                end={<Money n={safe(() => itemTotal(x))} />}
                on={() => expand(i === expanded ? -1 : i)}
              />
              {expanded === i && (
                <>
                  {store?.track && !ret && (
                    <Field
                      label="صنف المخزون"
                      options={options(
                        active(b.products).filter(scope(e.w)),
                        stock ? "اختر الصنف" : "إدخال حر",
                      )}
                      v={x.product}
                      set={(id) => {
                        const p = by(b.products, id);
                        setLine(
                          i,
                          p
                            ? {
                                name: p.name,
                                product: id,
                                unit: p.unit,
                                price:
                                  k === "move"
                                    ? "0"
                                    : k === "sale"
                                      ? p.price
                                      : p.cost,
                                service: false,
                              }
                            : blankLine(),
                        );
                        confirmMove(false);
                      }}
                    />
                  )}
                  <Field
                    name={"line" + i}
                    label="اسم البند"
                    readOnly={!!x.product || ret}
                    v={x.name}
                    set={(name) => setLine(i, { name })}
                    error={issueFor("line" + i)}
                  />
                  <div className="pair">
                    <Field
                      label="الكمية"
                      type="decimal"
                      v={x.qty}
                      set={(qty) => setLine(i, { qty })}
                    />
                    <Field
                      label="الوحدة"
                      v={x.unit}
                      readOnly={!!x.product || ret}
                      list="units"
                      set={(unit) => setLine(i, { unit })}
                    />
                  </div>
                  <datalist id="units">
                    {split(store?.units || "").map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </datalist>
                  {k !== "move" && (
                    <Field
                      label="سعر الوحدة"
                      type="decimal"
                      v={x.price}
                      set={(price) => setLine(i, { price })}
                    />
                  )}
                  {x.product && (
                    <small>
                      المتاح الآن {l.stock.get(x.product)?.qty.toFixed() || 0}{" "}
                      {x.unit}
                    </small>
                  )}
                  {!stock && !x.product && (
                    <>
                      <Toggle
                        v={x.service}
                        set={(service) => setLine(i, { service })}
                      >
                        خدمة
                      </Toggle>
                      {!x.service && (
                        <Field
                          label="تكلفة الوحدة"
                          type="decimal"
                          v={x.cost}
                          set={(cost) => setLine(i, { cost })}
                          hint={
                            !x.cost ? "بضاعة غير متتبعة · التكلفة ناقصة" : ""
                          }
                        />
                      )}
                    </>
                  )}
                  {e.lines.length > 1 && (
                    <Link
                      cls="red"
                      on={() => {
                        set({ lines: e.lines.filter((_, j) => j !== i) });
                        expand(0);
                      }}
                    >
                      حذف البند
                    </Link>
                  )}
                </>
              )}
            </section>
          ))}
          {!stock && !ret && (
            <Link
              on={() => {
                expand(e.lines.length);
                set({ lines: [...e.lines, blankLine()] });
              }}
            >
              + إضافة بند
            </Link>
          )}
          {k === "move" ? (
            <>
              <Field
                label="إلى مستودع"
                v={target}
                options={options(
                  active(b.warehouses).filter((a) => a.id !== e.w && a.track),
                )}
                set={(id) => {
                  destination(id);
                  set({ dest: "" });
                  confirmMove(false);
                }}
              />
              <Field
                label="الصنف الوجهة"
                error={issueFor("الصنف الوجهة")}
                v={e.dest}
                set={(dest) => {
                  set({ dest });
                  confirmMove(false);
                }}
                options={options(
                  active(b.products)
                    .filter(
                      (p) => p.w === target && p.unit === e.lines[0]?.unit,
                    )
                    .map((p) => ({ ...p, name: p.name + " · " + p.unit })),
                )}
              />
              <Toggle v={checked} set={confirmMove}>
                أؤكد توافق الصنف والوحدة
              </Toggle>
            </>
          ) : (
            <Row title="المجموع" end={<Money n={total} />} />
          )}
        </>
      )}
      {canPay && (
        <>
          <Tabs
            items={["نقدي", "آجل", "جزئي", "أقساط"]}
            v={mode}
            set={modeSet}
          />
          {expense && mode !== "نقدي" && contactField}
          {["أقساط", "جزئي"].includes(mode) && (
            <Field
              label="المدفوع"
              type="decimal"
              v={paid}
              set={pay}
              error={issueFor("المدفوع")}
              hint={
                <>
                  المتبقي <Money n={total - initial} />
                </>
              }
            />
          )}
          {mode === "أقساط" ? (
            <>
              {plan.map((p, i) => (
                <div key={i} className="pair">
                  <Field
                    label="موعد القسط"
                    type="date"
                    v={p.date}
                    set={(date) =>
                      schedule(
                        plan.map((x, j) => (i === j ? { ...x, date } : x)),
                      )
                    }
                  />
                  <Field
                    label="القيمة"
                    type="decimal"
                    v={p.amount}
                    set={(amount) =>
                      schedule(
                        plan.map((x, j) => (i === j ? { ...x, amount } : x)),
                      )
                    }
                  />
                  <Link on={() => schedule(plan.filter((_, j) => j !== i))}>
                    حذف
                  </Link>
                </div>
              ))}
              <Link
                on={() =>
                  schedule([...plan, { date: e.due || today(), amount: "" }])
                }
              >
                + قسط
              </Link>
            </>
          ) : (
            mode !== "نقدي" && (
              <Field
                label="الاستحقاق"
                error={issueFor("الاستحقاق")}
                type="date"
                v={e.due}
                set={(due) => set({ due })}
              />
            )
          )}
        </>
      )}
      {invoice && accountField}
      {["ar", "ap"].includes(k) && (
        <Field
          label="الاستحقاق"
          error={issueFor("الاستحقاق")}
          type="date"
          v={e.due}
          set={(due) => set({ due })}
        />
      )}
      <details open={k === "count" || !!imported || !!issueFor("التاريخ")}>
        <summary>تفاصيل إضافية</summary>
        <Field
          label="التاريخ"
          type="date"
          v={e.date}
          set={(date) => set({ date })}
          error={issueFor("التاريخ")}
        />
        {invoice && (
          <>
            <Field
              label="مرجع الشركة"
              v={e.external}
              set={(external) => set({ external })}
            />
            <div className="pair">
              <Field label="الخصم" type="decimal" v={discount} set={disc} />
              <Field
                label="الضريبة %"
                type="decimal"
                v={e.tax}
                set={(tax) => set({ tax })}
              />
            </div>
          </>
        )}
        <Field
          label="طريقة الدفع"
          options={["نقدي", "تحويل", "بطاقة", "شيك", "أخرى"]}
          v={e.method}
          set={(method) => set({ method })}
        />
        {expense && (
          <Field
            label="تذكير متكرر"
            v={repeat}
            set={recur}
            options={[["", "بدون"], "شهري", "أسبوعي", "يومي"]}
          />
        )}
        <Field
          label="ملاحظات"
          v={e.notes}
          type="area"
          set={(notes) => set({ notes })}
          error={issueFor("ملاحظات")}
        />
        <Upload on={(file) => set({ file })} />
        {e.file && <small>{by(b.files, e.file)?.name}</small>}
      </details>
      {correct && (
        <Field
          label="سبب التصحيح"
          v={reason}
          set={why}
          error={issueFor("سبب التصحيح")}
        />
      )}
      {invoice && !correct && <Link on={() => prepare(true)}>حفظ مسودة</Link>}
      {issue.text && (
        <p className="red" tabIndex={-1} id="issue" role="alert">
          {issue.text}
        </p>
      )}
      <Primary sticky>
        مراجعة {payment ? (k === "in" ? "القبض" : "الدفع") : kinds[k]}
      </Primary>
    </form>
  );
}
