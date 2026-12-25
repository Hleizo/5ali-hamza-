import React, { useEffect, useState } from "react";
import {
  useApp,
  useBlob,
  useDraft,
  Field,
  Row,
  Link,
  Primary,
  Heading,
  Pager,
  options,
  Range,
  validMessage,
} from "./ui";
import { Doc, by, active, scope, today, uid, month, end } from "./model";
import { createPrint, templates, PrintData } from "./print";
import { Attachment, Upload, download } from "./files";
import { extract } from "./parse";
import { check } from "./accounting";
export function Documents() {
  const { b, w, route, go } = useApp();
  if (route.page === "capture") return <Capture />;
  if (route.page === "files")
    return route.id ? (
      <>
        <Attachment id={route.id} />
        <p className="whitespace-pre-wrap">{by(b.files, route.id)?.text}</p>
        <Link on={() => go("capture", { file: route.id })}>
          استخدام المستند
        </Link>
      </>
    ) : (
      <Pager
        list={b.files.filter(
          (f) =>
            !w ||
            !f.w ||
            f.w === w ||
            b.entries.some((e) => e.w === w && e.file === f.id),
        )}
        render={(f) => (
          <Row key={f.id} title={f.name} on={() => go("files", { id: f.id })} />
        )}
      />
    );
  if (route.page === "document" || route.page === "preview") return <Builder />;
  return (
    <>
      <Heading>مستند جديد</Heading>
      {Object.entries(templates).map(([kind, title]) => (
        <Row
          key={kind}
          title={title}
          arrow
          on={() => go("document", { kind, w })}
        />
      ))}
      <Heading>النسخ المحفوظة</Heading>
      <Pager
        list={b.docs.filter(scope(w)).reverse()}
        render={(d) => (
          <Row
            key={d.id}
            title={d.title}
            note={d.created + " · نسخة " + d.version}
            on={() => go("preview", { id: d.id })}
          />
        )}
      />
    </>
  );
}
function Capture() {
  const { b, w, repo, save, go, route, notify } = useApp(),
    [file, select] = useState(route.file || ""),
    [message, status] = useState(""),
    [existing, set] = useState(route.id || ""),
    [kind, type] = useState(route.id ? "attach" : "buy");
  const f = by(b.files, file),
    guess = extract(f?.text || "");
  async function read(id: string) {
    select(id);
    status("جاري قراءة الملف…");
    try {
      const { recognize } = await import("./ocr");
      const text = await recognize(await repo.file(id), status);
      if (
        await save(
          (copy) => {
            const item = by(copy.files, id);
            if (!item) throw Error("أعد فتح الملف من المرفقات");
            item.text = text;
          },
          { action: "قراءة مستند" },
        )
      )
        status(text ? "" : "تعذّرت القراءة. أدخل البيانات يدوياً.");
    } catch {
      status("تعذّرت القراءة. أدخل البيانات يدوياً.");
    }
  }
  useEffect(() => {
    if (file && !f?.text && !message) void read(file);
  }, [file]);
  async function proceed() {
    if (kind === "attach") {
      if (!existing || !file) return notify("اختر الملف والحركة");
      if (
        by(b.entries, existing)?.file &&
        !confirm("استبدال الرابط السابق؟ سيبقى الملف ضمن المرفقات.")
      )
        return;
      if (
        await save(
          (copy) => {
            const e = by(copy.entries, existing)!;
            e.file = file;
          },
          { action: "إرفاق مستند", after: existing },
        )
      )
        go("detail", { id: existing }, true);
    } else go("entry", { kind, w, file }, true);
  }
  return (
    <>
      <Upload camera label="الكاميرا" on={select} />
      <Upload label="اختيار صورة أو ملف PDF" on={select} />
      {f && (
        <>
          <details>
            <summary>الملف الأصلي · {f.name}</summary>
            <Attachment id={file} />
          </details>
          <p role="status">{message}</p>
          <p className="amber">قراءة أولية · تحقّق من كل القيم قبل الترحيل</p>
          {Object.entries(guess).map(([key, val], i) => (
            <Row
              key={key}
              title={
                [
                  "الشركة",
                  "التاريخ",
                  "المرجع",
                  "الإجمالي",
                  "الضريبة",
                  "البنود",
                ][i]
              }
              end={
                <bdi className={val.length ? "" : "amber"}>
                  {Array.isArray(val) ? val.length : val || "بحاجة لمراجعة"}
                </bdi>
              }
            />
          ))}
          {guess.ref && b.entries.some((e) => e.external === guess.ref) && (
            <p className="red">مرجع فاتورة مكرر</p>
          )}
          <details>
            <summary>النص المستخرج</summary>
            <p className="whitespace-pre-wrap">{f.text}</p>
          </details>
        </>
      )}
      <Field
        label="استخدام الملف"
        options={[
          ["buy", "فاتورة شراء"],
          ["sale", "فاتورة بيع"],
          ["expense", "مصروف"],
          ["attach", "إرفاق بحركة موجودة"],
        ]}
        v={kind}
        set={type}
      />
      {kind === "attach" && (
        <Field
          label="الحركة"
          v={existing}
          options={options(
            b.entries
              .filter(scope(w))
              .map((e) => ({ id: e.id, name: e.ref + " · " + e.date })),
          )}
          set={set}
        />
      )}
      <Primary sticky on={proceed}>
        {kind === "attach" ? "إرفاق" : "فتح المسودة للمراجعة"}
      </Primary>
    </>
  );
}
const englishTitles: Record<string, string> = {
  invoice: "Invoice",
  receipt: "Payment receipt",
  quote: "Quotation",
  statement: "Account statement",
  sheet: "Data sheet",
};
function Builder() {
  const { b, w, route, l, go, save, notify, repo } = useApp(),
    saved = by(b.docs, route.id || ""),
    kind = saved?.kind || route.kind || "sheet",
    sheet = kind === "sheet",
    quote = kind === "quote",
    record = ["invoice", "receipt"].includes(kind);
  const [d, set] = useDraft<Doc>(
    () =>
      saved || {
        id: uid(),
        title: templates[kind as keyof typeof templates],
        kind,
        recipient: route.contact || "",
        brand: "",
        logo: "",
        image: "",
        language: "العربية",
        description: "",
        rows: [quote ? ["", "1", "", ""] : ["", "", ""]],
        sections: "",
        footer: b.profile.footer,
        notes: "",
        product: "",
        w: route.w ?? w,
        entry: route.id || "",
        from: route.date || month(),
        to: route.filter || end(),
        version: 1,
        created: today(),
        snapshot: "",
      },
  );
  const [view, preview] = useState<PrintData | undefined>(() =>
      saved ? JSON.parse(saved.snapshot) : undefined,
    ),
    [busy, status] = useState(false);
  const choices = l.events
    .filter(scope(d.w))
    .filter((x) =>
      kind === "invoice"
        ? ["sale", "buy", "returnSale", "returnBuy"].includes(x.kind)
        : ["in", "out"].includes(x.kind),
    );
  const logos = [b.profile, ...b.contacts].filter((c) => c.logo);
  function open() {
    try {
      check(
        d.title.trim() &&
          (!record || d.entry) &&
          (!["quote", "sheet", "statement"].includes(kind) || d.recipient),
        "اختر المستلم أو السجل وأدخل العنوان",
      );
      check(d.w || kind === "statement", "اختر المستودع");
      preview(createPrint(b, l, d));
      window.scrollTo(0, 0);
    } catch (e) {
      notify(validMessage(e));
    }
  }
  async function store(copy = false) {
    const next = {
      ...d,
      id: uid(),
      created: today(),
      version: copy ? 1 : saved ? d.version + 1 : d.version,
      snapshot: JSON.stringify(view),
    };
    if (
      await save((book) => book.docs.push(next), {
        action: copy ? "تكرار مستند" : "حفظ نسخة",
        after: next.title,
      })
    )
      go("preview", { id: next.id }, true);
  }
  async function pdf(share: boolean) {
    status(true);
    try {
      const { makePDF } = await import("./pdf"),
        blob = await makePDF(view!, repo),
        name = "Daftari-" + d.created + ".pdf";
      const files = [new File([blob], name, { type: blob.type })];
      if (share && navigator.canShare?.({ files }))
        await navigator.share({ files, title: d.title });
      else download(blob, name);
    } catch (err) {
      if (!(err instanceof Error && err.name === "AbortError"))
        notify("تعذّر إنشاء المستند. جرّب الطباعة.");
    } finally {
      status(false);
    }
  }
  if (view)
    return (
      <>
        <Preview data={view} />
        <div className="actions">
          <Link on={() => preview(undefined)}>تعديل</Link>
          <Link on={() => store()}>حفظ نسخة</Link>
          <Link on={() => store(true)}>تكرار</Link>
          <Link on={() => window.print()}>طباعة</Link>
          <Link on={() => pdf(true)}>مشاركة</Link>
        </div>
        <Primary disabled={busy} on={() => pdf(false)}>
          {busy ? "جاري إعداد المستند…" : "تنزيل PDF"}
        </Primary>
      </>
    );
  const columns = quote
    ? ["الصنف أو الخدمة", "الكمية", "الوحدة", "السعر"]
    : ["المواصفة", "القيمة", "الوحدة"];
  return (
    <>
      <Field
        label="اللغة"
        options={["العربية", "English"]}
        v={d.language}
        set={(language) =>
          set({
            language,
            title:
              language === "English"
                ? englishTitles[kind]
                : templates[kind as keyof typeof templates],
          })
        }
      />
      <Field label="العنوان" v={d.title} set={(title) => set({ title })} />
      <Field
        label="المستودع"
        options={options(active(b.warehouses))}
        v={d.w}
        set={(w) => set({ w, entry: "" })}
      />
      {record ? (
        <Field
          label="المستند الأصلي"
          options={options(
            choices.map((x) => ({
              id: x.id,
              name: x.ref + " · " + (by(b.contacts, x.contact)?.name || ""),
            })),
          )}
          v={d.entry}
          set={(entry) =>
            set({ entry, recipient: by(b.entries, entry)?.contact || "" })
          }
        />
      ) : (
        <Field
          label="إعداد لصالح"
          options={options(active(b.contacts))}
          v={d.recipient}
          set={(recipient) => set({ recipient })}
        />
      )}
      <Field
        label={record ? "لون الهوية · يبقى اسم المُصدر وشعاره" : "هوية المستند"}
        options={options(active(b.contacts), b.profile.name)}
        v={d.brand}
        set={(brand) => set({ brand })}
      />
      {!record && (
        <Field
          label="الشعار"
          options={options(
            logos.map((c) => ({ name: c.name, id: c.logo })),
            "شعار الهوية",
          )}
          v={d.logo}
          set={(logo) => set({ logo })}
        />
      )}
      {kind === "statement" && (
        <Range a={d.from} b={d.to} set={(from, to) => set({ from, to })} />
      )}
      {sheet && (
        <>
          <Field
            label="استيراد مواصفات صنف"
            options={options(active(b.products).filter(scope(d.w)))}
            v=""
            set={(id) => {
              const p = by(b.products, id);
              if (p)
                set({
                  product: p.name,
                  rows: p.attrs.split("\n").map((x) => {
                    const [a, ...rest] = x.split(":");
                    return [a, rest.join(":"), p.unit];
                  }),
                });
            }}
          />
          <Field
            label="المنتج أو الخدمة"
            v={d.product}
            set={(product) => set({ product })}
          />
          <Upload label="صورة المنتج" image on={(image) => set({ image })} />
          <Field
            label="الوصف"
            v={d.description}
            type="area"
            set={(description) => set({ description })}
          />
        </>
      )}
      {(sheet || quote) && (
        <>
          <Heading>الجدول</Heading>
          {d.rows.map((row, i) => (
            <section key={i}>
              <div className="pair">
                {columns.map((label, j) => (
                  <Field
                    key={label}
                    label={label}
                    v={row[j]}
                    set={(s) =>
                      set({
                        rows: d.rows.map((r, k) =>
                          i === k ? r.map((v, a) => (a === j ? s : v)) : r,
                        ),
                      })
                    }
                  />
                ))}
              </div>
              <Link
                cls="red"
                on={() => set({ rows: d.rows.filter((_, a) => a !== i) })}
              >
                حذف السطر
              </Link>
            </section>
          ))}
          <Link on={() => set({ rows: [...d.rows, columns.map(() => "")] })}>
            + سطر
          </Link>
          <Field
            label="أقسام مخصصة"
            type="area"
            v={d.sections}
            set={(sections) => set({ sections })}
          />
        </>
      )}
      <Field
        label="ملاحظات للمستلم"
        type="area"
        v={d.notes}
        set={(notes) => set({ notes })}
      />
      <Field label="التذييل" v={d.footer} set={(footer) => set({ footer })} />
      <Primary sticky on={open}>
        معاينة المستند
      </Primary>
    </>
  );
}
function Preview({ data: d }: { data: PrintData }) {
  const logo = useBlob(d.logo || ""),
    image = useBlob(d.image || "");
  return (
    <article dir={d.english ? "ltr" : "rtl"} className="paper">
      <div className="spread">
        <h2 style={{ color: d.color }}>{d.company}</h2>
        {logo && (
          <img alt="" src={logo} className="max-w-24 max-h-20 object-contain" />
        )}
      </div>
      <h1>{d.title}</h1>
      {d.info.map((s, i) => (
        <p key={i}>
          <bdi>{s}</bdi>
        </p>
      ))}
      {image && <img alt="" src={image} className="max-h-52 object-contain" />}
      <table>
        <thead>
          <tr>
            {d.headers.map((s, i) => (
              <th key={i}>{s}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {d.rows.map((r, i) => (
            <tr key={i}>
              {r.map((s, j) => (
                <td key={j}>
                  <bdi>{s}</bdi>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {d.summary?.map(([title, n], i) => (
        <Row
          key={i}
          title={title}
          cls={i === d.summary!.length - 1 ? "final" : ""}
          end={<bdi>{n}</bdi>}
        />
      ))}
      <p className="whitespace-pre-wrap">{d.footer}</p>
    </article>
  );
}
