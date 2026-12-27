import {
  ArrowLeft,
  Building2,
  Warehouse as WarehouseIcon,
  ImagePlus,
  RotateCcw,
  PlayCircle,
} from "lucide-react";
import { Migration } from "./Migration";
import { Logout } from "./Login";
import { Brand, Studio } from "./Studio";
import React, { useState } from "react";
import {
  Book,
  Warehouse,
  Company,
  Product,
  active,
  by,
  scope,
  newWarehouse,
  newCompany,
  uid,
  blank,
  number,
  kinds,
  fils,
  dec,
  today,
  digits,
} from "./model";
import { check, ledger, report, zero, postEntry } from "./accounting";
import {
  useApp,
  useFilter,
  Field,
  Money,
  Primary,
  Toggle,
  Link,
  Row,
  Pager,
  Empty,
  Heading,
  Directory,
  useDraft,
  options,
  wh,
  useBlob,
} from "./ui";
import { download, Upload } from "./files";
import { Repository } from "./repository";
function addWarehouse(b: Book, x: Warehouse, n: string, date: string) {
  check(x.name.trim() && x.activity.trim(), "أدخل اسم المستودع ونشاطه");
  b.warehouses.push(x);
  const id = uid();
  b.accounts.push({ id, name: "صندوق " + x.name, w: x.id, bank: false });
  if (n)
    postEntry(b, {
      ...blank("open", x.id, number(b, "open")),
      account: id,
      date,
      amount: fils(n),
    });
}
export function Setup() {
  const { save, b, switchW, go, demo } = useApp();
  const [s, set] = useDraft(() => ({
    name: "",
    owner: "",
    warehouse: "",
    activity: "",
    amount: "",
    date: today(),
    stock: true,
    logo: "",
    opening: false,
  }));
  async function start() {
    const x = {
      ...newWarehouse(),
      name: s.warehouse,
      activity: s.activity,
      track: s.stock,
    };
    if (
      await save(
        (copy) => {
          copy.profile = {
            ...copy.profile,
            name: s.name,
            owner: s.owner,
            logo: s.logo,
          };
          addWarehouse(copy, x, s.amount, s.date);
        },
        { action: "فتح الدفتر", after: s },
      )
    ) {
      switchW(x.id);
      go(s.opening ? "opening" : "home", {}, true);
    }
  }
  return (
    <div className="welcome">
      <div className="welcome-top">
        <h1>
          <Brand />
        </h1>
        <Link cls="try" on={() => location.assign("/?demo")}>
          <PlayCircle />
          جرّب بيانات تجريبية
        </Link>
      </div>
      <Studio />
      <form
        className="onboard"
        onSubmit={(e) => {
          e.preventDefault();
          void start();
        }}
      >
        <div className="onboard-title">
          <h2>إعداد الدفتر</h2>
          <p>أدخل بيانات منشأتك وأول مستودع لتبدأ.</p>
        </div>
        <section>
          <Heading>
            <Building2 />
            معلومات المنشأة
          </Heading>
          <div className="pair">
            <Field
              label="اسم المالك"
              placeholder="الاسم الكامل"
              required
              v={s.owner}
              set={(owner) => set({ owner })}
            />
            <Field
              label="اسم المنشأة"
              placeholder="اسم الشركة أو المحل"
              required
              v={s.name}
              set={(name) => set({ name })}
            />
          </div>
          <details className="logo-choice">
            <summary>
              <ImagePlus />
              شعار المنشأة <small>اختياري</small>
            </summary>
            <Upload image label="اختيار صورة" on={(logo) => set({ logo })} />
            {by(b.files, s.logo)?.name}
          </details>
        </section>
        <section>
          <Heading>
            <WarehouseIcon />
            أول مستودع
          </Heading>
          <div className="pair">
            <Field
              label="اسم المستودع"
              placeholder="مثال، مستودع سحاب"
              v={s.warehouse}
              required
              set={(warehouse) => set({ warehouse })}
            />
            <Field
              label="النشاط"
              placeholder="نوع البضاعة أو الخدمة"
              required
              v={s.activity}
              set={(activity) => set({ activity })}
            />
          </div>
          <Toggle v={s.stock} set={(stock) => set({ stock })}>
            تتبّع كميات المخزون
          </Toggle>
          <div className="pair">
            <Field
              label="رصيد الصندوق الافتتاحي"
              v={s.amount}
              type="decimal"
              placeholder="0.000"
              set={(amount) => set({ amount })}
            />
            <Field
              label="بتاريخ"
              required
              type="date"
              v={s.date}
              set={(date) => set({ date })}
            />
          </div>
          <Toggle v={s.opening} set={(opening) => set({ opening })}>
            إضافة ذمم افتتاحية للعملاء والموردين
          </Toggle>
        </section>
        <Primary>
          فتح الدفتر <ArrowLeft />
        </Primary>
        <details className="restore-choice">
          <summary>
            <RotateCcw />
            استعادة نسخة احتياطية
          </summary>
          <Backups restoreOnly />
        </details>
      </form>
      {!demo && <Logout />}
    </div>
  );
}
export function Settings() {
  const { route, b, w, go, l, demo, switchW } = useApp(),
    [q, search] = useFilter("q", "");
  const id = route.id || "";
  switch (route.page) {
    case "admin":
      return (
        <>
          <Heading>المنشأة</Heading>
          <Directory
            items={[
              [
                "معلومات المنشأة والشعار",
                "settings",
                "profile",
                b.profile.name,
              ],
              [
                "المستودعات والمخزون",
                "warehouses",
                "",
                String(active(b.warehouses).length),
              ],
              ["الأرصدة الافتتاحية", "opening"],
              ["حسابات الدفع", "accountList"],
              ["الشركات والأشخاص", "contacts"],
              [
                "تصنيفات المصاريف والوحدات",
                "warehouses",
                "settings",
                "ضمن إعدادات كل مستودع",
              ],
            ]}
          />
          <Heading>التفضيلات</Heading>
          <Directory
            items={[
              [
                "قوالب المستندات والترقيم",
                "settings",
                "templates",
                b.profile.prefix,
              ],
              ["الضريبة", "settings", "tax", b.profile.tax || "غير مفعّلة"],
              ["التنبيهات والبحث المحلي", "settings", "preferences"],
            ]}
          />
          <Heading>المراجعة والبيانات</Heading>
          <Directory
            items={[
              ["مراجعة الحركات", "review"],
              [
                "إقفال الفترة",
                "settings",
                "lock",
                b.profile.locked || "مفتوحة",
              ],
              ["سجل التعديلات", "audit"],
              ["النسخ الاحتياطي والاستعادة", "backup"],
            ]}
          />
          <p className="quiet">
            {demo
              ? "البيانات التجريبية محفوظة في هذا المتصفح فقط."
              : "تتم مزامنة دفتر المنشأة بين أجهزتك. احتفظ بنسخة احتياطية."}
          </p>
          {!demo && <Logout />}
          <Link on={() => location.assign(demo ? "/" : "/?demo")}>
            {demo ? "العودة لدفتر المنشأة" : "تجربة دفتر منفصل"}
          </Link>
        </>
      );
    case "settings":
      return <Preferences />;
    case "opening":
      return (
        <>
          <p className="quiet">
            الأرصدة الافتتاحية لا تدخل ضمن المبيعات أو المصروفات.
          </p>
          {(["open", "ar", "ap", "stock"] as const).map((kind) => (
            <Row
              key={kind}
              title={kinds[kind]}
              arrow
              on={() => go("entry", { kind, w })}
            />
          ))}
        </>
      );
    case "accountList":
      return (
        <>
          <Link on={() => go("edit", { kind: "account" })}>+ حساب</Link>
          {active(b.accounts).map((a) => (
            <Row
              key={a.id}
              title={a.name}
              note={
                (a.bank ? "بنك" : "صندوق") +
                " · " +
                (a.w ? wh(b, a.w) : "مشترك")
              }
              end={<Money n={l.cash.get(a.id) || 0} />}
              on={() => go("edit", { kind: "account", id: a.id })}
            />
          ))}
        </>
      );
    case "contacts":
      return (
        <>
          <Link on={() => go("edit", { kind: "contact" })}>+ شركة أو شخص</Link>
          <Field label="بحث بالاسم أو الهاتف" v={q} set={search} />
          <Pager
            list={active(b.contacts).filter((c) =>
              (c.name + c.company + c.phone).includes(q),
            )}
            render={(c) => (
              <Row
                key={c.id}
                title={c.name}
                note={<bdi>{c.phone}</bdi>}
                on={() => go("contact", { id: c.id })}
              />
            )}
          />
        </>
      );
    case "warehouses":
      return (
        <>
          <Link on={() => go("edit", { kind: "warehouse" })}>+ مستودع</Link>
          {active(b.warehouses).map((x) => (
            <Row
              key={x.id}
              title={x.name}
              note={x.activity}
              arrow
              on={() => {
                switchW(x.id);
                go(id === "settings" ? "edit" : "warehouse", {
                  kind: "warehouse",
                  w: x.id,
                  id: x.id,
                });
              }}
            />
          ))}
        </>
      );
    case "warehouse": {
      const x = by(b.warehouses, id)!;
      if (!x) return <Empty />;
      return (
        <>
          <h2>{x.name}</h2>
          <small>
            {x.activity} · {x.location}
          </small>
          <Link on={() => go("edit", { kind: "warehouse", id, w: id })}>
            إعدادات المستودع
          </Link>
          {x.track ? (
            <>
              <div className="actions">
                <Link on={() => go("edit", { kind: "product", w: id })}>
                  + صنف
                </Link>
                <Link on={() => go("entry", { kind: "stock", w: id })}>
                  رصيد مخزون
                </Link>
                <Link on={() => go("entry", { kind: "move", w: id })}>
                  نقل مخزون
                </Link>
              </div>
              <Field label="البحث بالاسم أو الرمز" v={q} set={search} />
              <Pager
                list={active(b.products)
                  .filter(scope(id))
                  .filter((p) => (p.name + p.sku).includes(q))}
                render={(p) => {
                  const s = l.stock.get(p.id) || zero();
                  return (
                    <Row
                      key={p.id}
                      title={p.name}
                      note={
                        <>
                          <bdi>{p.sku}</bdi> {p.attrs}{" "}
                          {s.qty.lte(dec(p.low)) && (
                            <span className="amber"> · مخزون منخفض</span>
                          )}
                        </>
                      }
                      end={
                        <>
                          <bdi>{s.qty.toFixed()}</bdi> {p.unit}
                        </>
                      }
                      on={() => go("product", { id: p.id, w: id })}
                    />
                  );
                }}
              />
            </>
          ) : (
            <p>تتبّع المخزون متوقف</p>
          )}
        </>
      );
    }
    case "product": {
      const p = by(b.products, id)!,
        s = l.stock.get(id) || zero();
      return (
        <>
          <h2>{p.name}</h2>
          <p>
            <bdi>{p.sku}</bdi> {p.attrs}
          </p>
          <Row title="المتوفر" end={s.qty.toFixed() + " " + p.unit} />
          <Row
            title="متوسط التكلفة"
            end={
              <Money
                n={s.qty.gt(0) ? Math.round(s.worth / s.qty.toNumber()) : 0}
              />
            }
          />
          <Row title="قيمة المخزون" end={<Money n={s.worth} />} />
          <Row title="سعر البيع" end={<Money n={fils(p.price)} />} />
          <Link on={() => go("edit", { kind: "product", id, w: p.w })}>
            تعديل الصنف
          </Link>
          <Heading>حركات المخزون</Heading>
          <Pager
            list={l.movements.filter((x) => x.id === id).reverse()}
            render={(x, i) => (
              <Row
                key={i}
                title={kinds[x.e.kind]}
                note={x.e.date + " · " + x.e.ref}
                end={<bdi>{x.qty}</bdi>}
                on={() => go("detail", { id: x.e.id })}
              />
            )}
          />
        </>
      );
    }
    case "backup":
      return <Backups />;
    case "audit":
      return (
        <Pager
          list={b.audit.slice().reverse()}
          render={(a) => (
            <details key={a.key}>
              <summary>
                {a.action}
                <small>
                  {a.actor} ·{" "}
                  {new Date(a.at).toLocaleString("ar-JO-u-nu-latn", {
                    timeZone: "Asia/Amman",
                  })}
                </small>
              </summary>
              {[a.before, a.after].map((s, i) => {
                let data;
                try {
                  data = JSON.parse(s);
                } catch {
                  return null;
                }
                return (
                  data && (
                    <React.Fragment key={i}>
                      <Row
                        title={i ? "بعد" : "قبل"}
                        end={
                          typeof data.amount === "number" ? (
                            <Money n={data.amount} />
                          ) : (
                            data.name || ""
                          )
                        }
                      />
                      <pre dir="auto" className="text-sm whitespace-pre-wrap">
                        {JSON.stringify(data, null, 2)}
                      </pre>
                    </React.Fragment>
                  )
                );
              })}
              <p>{a.reason}</p>
            </details>
          )}
        />
      );
    default:
      return <Edit />;
  }
}
function Preferences() {
  const { b, route, save, back } = useApp(),
    [p, set] = useDraft(() => b.profile),
    type = route.id;
  const [next, num] = useState(String(p.next));
  async function submit() {
    if (
      b.profile.locked !== p.locked &&
      !confirm(
        p.locked < b.profile.locked
          ? "تأكيد إعادة فتح الفترة؟"
          : "تأكيد إقفال الفترة؟",
      )
    )
      return;
    if (
      await save(
        (copy) => {
          const n = Number(digits(next));
          check(
            Number.isSafeInteger(n) &&
              n > 0 &&
              p.prefix &&
              p.name.trim() &&
              p.title.trim() &&
              dec(p.tax).gte(0),
            "تحقق من الاسم والترقيم والضريبة",
          );
          copy.profile = { ...p, next: n };
        },
        { action: "تعديل الإعدادات", before: b.profile, after: p },
      )
    )
      back();
  }
  return (
    <>
      {type === "profile" && (
        <>
          <Field
            label="اسم التطبيق"
            v={p.title}
            set={(title) => set({ title })}
          />
          <Field label="المالك" v={p.owner} set={(owner) => set({ owner })} />
          <CompanyFields c={p} update={set} />
        </>
      )}
      {type === "templates" && (
        <>
          <Field
            label="بادئة رقم فاتورة البيع"
            v={p.prefix}
            set={(prefix) => set({ prefix })}
          />
          <Field label="الرقم التالي" v={next} set={num} />
          <Field
            label="تذييل المستندات"
            type="area"
            v={p.footer}
            set={(footer) => set({ footer })}
          />
        </>
      )}
      {type === "tax" && (
        <Field
          label="نسبة الضريبة الافتراضية %"
          type="decimal"
          hint="اتركها فارغة لإيقافها"
          v={p.tax}
          set={(tax) => set({ tax })}
        />
      )}
      {type === "lock" && (
        <>
          <Field
            type="date"
            label="إقفال حتى تاريخ"
            v={p.locked}
            set={(locked) => set({ locked })}
          />
          <Link cls="red" on={() => set({ locked: "" })}>
            إعادة فتح الفترة
          </Link>
        </>
      )}
      {type === "preferences" && (
        <>
          <Toggle v={p.alerts} set={(alerts) => set({ alerts })}>
            تنبيهات أثناء فتح التطبيق
          </Toggle>
          <Toggle v={p.suggest} set={(suggest) => set({ suggest })}>
            اقتراح أسئلة في البحث المحلي
          </Toggle>
          <Toggle v={p.arabic} set={(arabic) => set({ arabic })}>
            أرقام عربية لأوقات المواعيد
          </Toggle>
        </>
      )}
      <Primary sticky on={submit}>
        حفظ الإعدادات
      </Primary>
    </>
  );
}
function CompanyFields({
  c,
  update,
}: {
  c: Company;
  update: (x: Partial<Company>) => void;
}) {
  const url = useBlob(c.logo);
  return (
    <>
      <Field
        label="الاسم"
        required
        v={c.name}
        set={(name) => update({ name })}
      />
      <Field
        label="الشركة"
        v={c.company}
        set={(company) => update({ company })}
      />
      <Field
        label="الهاتف"
        type="tel"
        v={c.phone}
        set={(phone) => update({ phone })}
      />
      <Field
        label="مهلة الدفع بالأيام"
        type="decimal"
        v={c.terms}
        set={(terms) => update({ terms })}
      />
      <Field
        label="ملاحظات داخلية"
        type="area"
        v={c.notes}
        set={(notes) => update({ notes })}
      />
      <Field
        label="لون المستندات"
        type="color"
        v={c.color}
        set={(color) => update({ color })}
      />
      {url && <img className="h-16 object-contain" alt="الشعار" src={url} />}
      <Upload
        label="شعار مصرح باستخدامه"
        image
        on={(logo) => update({ logo })}
      />
    </>
  );
}
function Edit() {
  const { b, w, route, save, back, go, switchW, l } = useApp(),
    k = route.kind,
    id = route.id || "",
    place = route.w || w,
    store = by(b.warehouses, place);
  const [x, X] = useDraft(() => by(b.warehouses, id) || newWarehouse()),
    [c, C] = useDraft(() => by(b.contacts, id) || newCompany()),
    [a, A] = useDraft(
      () =>
        by(b.accounts, id) || { id: uid(), w: place, name: "", bank: false },
    ),
    [p, P] = useDraft<Product>(
      () =>
        by(b.products, id) || {
          id: uid(),
          name: "",
          w: place,
          unit: "",
          sku: "",
          price: "",
          cost: "",
          low: "",
          attrs: "",
        },
    );
  const [amount, set] = useState(""),
    [date, day] = useState(today());
  const data =
      k === "warehouse" ? x : k === "contact" ? c : k === "account" ? a : p,
    list =
      k === "warehouse"
        ? "warehouses"
        : k === "account"
          ? "accounts"
          : k === "contact"
            ? "contacts"
            : "products";
  async function submit(archive = false) {
    if (archive && !confirm("أرشفة السجل مع الاحتفاظ بالحركات السابقة؟"))
      return;
    if (
      await save(
        (copy) => {
          check(data.name.trim(), "أدخل الاسم");
          if (k === "contact")
            check(
              !c.terms || /^\d{1,4}$/.test(digits(c.terms)),
              "أدخل مهلة بالأيام",
            );
          if (k === "product") {
            check(p.unit.trim(), "أدخل الوحدة");
            check(
              !p.sku ||
                !b.products.some(
                  (x) => x.id !== id && x.w === p.w && x.sku === p.sku,
                ),
              "رمز الصنف مستخدم في هذا المستودع",
            );
          }
          if (k === "warehouse" && !id) addWarehouse(copy, x, amount, date);
          else if (id) {
            const old = copy[list].find((t) => t.id === id)!;
            if (archive && k === "warehouse")
              check(active(b.warehouses).length > 1, "يجب إبقاء مستودع واحد");
            Object.assign(old, data, { archived: archive });
          } else if (k === "contact") copy.contacts.push(c);
          else if (k === "account") {
            copy.accounts.push(a);
            if (amount)
              postEntry(copy, {
                ...blank(
                  "open",
                  a.w || active(b.warehouses)[0].id,
                  number(copy, "open"),
                ),
                account: a.id,
                date,
                amount: fils(amount),
              });
          } else copy.products.push(p);
        },
        {
          action: archive ? "أرشفة" : "حفظ بيانات",
          before: b[list].find((t) => t.id === id),
          after: data,
        },
      )
    ) {
      if (archive) {
        if (k === "warehouse" && id === w)
          switchW(active(b.warehouses).find((t) => t.id !== id)!.id);
        go("admin", {}, true);
      } else if (k === "warehouse") {
        switchW(x.id);
        go("warehouse", { id: x.id, w: x.id }, true);
      } else back();
    }
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      {k === "warehouse" ? (
        <>
          <Field
            label="اسم المستودع"
            v={x.name}
            required
            set={(name) => X({ name })}
          />
          <Field
            label="النشاط"
            v={x.activity}
            required
            set={(activity) => X({ activity })}
          />
          <Field
            label="الموقع"
            v={x.location}
            set={(location) => X({ location })}
          />
          <Toggle v={x.track} set={(track) => X({ track })}>
            تتبّع المخزون
          </Toggle>
          <Field
            label="تصنيفات المصاريف"
            type="area"
            v={x.categories}
            set={(categories) => X({ categories })}
          />
          <Field label="الوحدات" v={x.units} set={(units) => X({ units })} />
          <Field
            label="حقول المواصفات"
            v={x.fields}
            set={(fields) => X({ fields })}
          />
        </>
      ) : k === "contact" ? (
        <CompanyFields c={c} update={C} />
      ) : k === "account" ? (
        <>
          <Field label="اسم الحساب" v={a.name} set={(name) => A({ name })} />
          {!id && (
            <Field
              label="التخصيص"
              options={options(active(b.warehouses), "حساب مشترك")}
              v={a.w}
              set={(w) => A({ w })}
            />
          )}
          <Toggle v={a.bank} set={(bank) => A({ bank })}>
            حساب بنكي
          </Toggle>
        </>
      ) : (
        <>
          <Field label="اسم الصنف" v={p.name} set={(name) => P({ name })} />
          <Field label="رمز الصنف SKU" v={p.sku} set={(sku) => P({ sku })} />
          <Field
            label="الوحدة"
            hint={store?.units}
            v={p.unit}
            readOnly={l.movements.some((m) => m.id === id)}
            set={(unit) => P({ unit })}
          />
          <Field
            label="سعر البيع"
            type="decimal"
            v={p.price}
            set={(price) => P({ price })}
          />
          <Field
            label="تكلفة الشراء"
            type="decimal"
            v={p.cost}
            set={(cost) => P({ cost })}
          />
          <Field
            label="حد التنبيه"
            type="decimal"
            v={p.low}
            set={(low) => P({ low })}
          />
          <Field
            label="المواصفات"
            hint={store?.fields}
            type="area"
            v={p.attrs}
            set={(attrs) => P({ attrs })}
          />
        </>
      )}
      {!id && ["warehouse", "account"].includes(k || "") && (
        <>
          <Field label="رصيد افتتاحي" type="decimal" v={amount} set={set} />
          <Field label="التاريخ" type="date" v={date} set={day} />
        </>
      )}
      <Primary sticky>حفظ</Primary>
      {id && (
        <Link cls="red" on={() => submit(true)}>
          أرشفة
        </Link>
      )}
    </form>
  );
}
function Backups({ restoreOnly = false }: { restoreOnly?: boolean }) {
  const { repo, b, save, notify, go, switchW, demo } = useApp(),
    [data, set] = useState<Awaited<ReturnType<Repository["preview"]>>>();
  return (
    <>
      <p>هذه النسخة تشمل الحركات والمرفقات. احفظها بمكان آمن خارج المتصفح.</p>
      {!restoreOnly && (
        <Primary
          on={async () => {
            try {
              download(await repo.backup(b), "daftari-" + today() + ".json");
            } catch {
              notify("تعذّر إنشاء النسخة");
            }
          }}
        >
          تنزيل نسخة احتياطية
        </Primary>
      )}
      {!demo ? (
        <Migration />
      ) : (
        <>
          <label className="field">
            استعادة نسخة
            <input
              type="file"
              accept=".json"
              onChange={async (e) => {
                set(undefined);
                try {
                  if (e.target.files?.[0])
                    set(await repo.preview(e.target.files[0]));
                } catch {
                  notify("نسخة غير صالحة أو غير متوافقة مع هذا الدفتر");
                }
              }}
            />
          </label>
          {data && (
            <>
              <Row
                title={data.book.profile.name}
                note={
                  data.book.entries.length +
                  " حركة · " +
                  data.book.files.length +
                  " مرفق"
                }
                end={
                  <Money
                    n={
                      report(data.book, ledger(data.book), "", "", "9999-12-31")
                        .current
                    }
                  />
                }
              />
              <Link
                cls="red"
                on={async () => {
                  if (
                    confirm("استبدال جميع بيانات الدفتر بهذه النسخة؟") &&
                    (await save(
                      (copy) => Object.assign(copy, data.book, { rev: b.rev }),
                      { action: "استعادة نسخة" },
                      data.files,
                      true,
                    ))
                  ) {
                    switchW(active(data.book.warehouses)[0]?.id || "");
                    go("home", {}, true);
                  }
                }}
              >
                تأكيد الاستعادة
              </Link>
            </>
          )}
        </>
      )}
    </>
  );
}
