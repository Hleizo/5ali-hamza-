import { useState } from "react";
import { repository, type Repository } from "./repository";
import { lists } from "./remote";
import { type Book, format, uid } from "./model";
import { check, ledger, report, validate } from "./accounting";
import { Link, Row, useApp, validMessage } from "./ui";
import { download } from "./files";
import { z } from "zod";

export function inspectImport(source: Book, remote: Book) {
  validate(source);
  check(source.warehouses.length, "لا توجد مستودعات محلية للنقل.");
  const ids = new Set(lists.flatMap((k) => remote[k].map((r) => r.id)));
  for (const k of lists)
    for (const item of source[k]) {
      check(
        z.uuid().safeParse(item.id).success,
        "تحتوي النسخة على بيانات تجريبية أو معرّفات غير مدعومة.",
      );
      check(!ids.has(item.id), "يوجد سجل مطابق في الدفتر المتصل.");
    }
  const warehouses = new Set(source.warehouses.map((w) => w.id));
  const contacts = new Set(source.contacts.map((c) => c.id));
  const entries = new Set(source.entries.map((e) => e.id));
  for (const d of source.docs)
    check(
      (!d.w || warehouses.has(d.w)) &&
        (!d.entry || entries.has(d.entry)) &&
        (!d.recipient || contacts.has(d.recipient)) &&
        (!d.brand || contacts.has(d.brand)),
      "مرجع مفقود في المستندات.",
    );
  for (const f of source.files)
    check(!f.w || warehouses.has(f.w), "مستودع المرفق غير موجود.");
  const hashes = source.files.map((x) => x.hash);
  check(
    new Set(hashes).size === hashes.length &&
      !remote.files.some((f) => hashes.includes(f.hash)),
    "توجد مرفقات مكررة.",
  );
  const refs = source.entries
    .filter((e) => !e.reversed && e.external)
    .map((e) => e.contact + "|" + e.external);
  check(new Set(refs).size === refs.length, "توجد فواتير خارجية مكررة.");
  check(
    !source.audit.some(
      (a) =>
        a.action === "بيانات تجريبية" || !z.uuid().safeParse(a.key).success,
    ),
    "لا يمكن نقل سجلات تجريبية أو غير معرّفة.",
  );
  check(
    !remote.rev,
    "لحماية الدفتر المتصل، لا يتم استبدال بياناته. الاستيراد متاح قبل إنشاء أول سجل فقط.",
  );
  const l = ledger(source);
  return [{ id: "", name: "كل المستودعات" }, ...source.warehouses].map((w) => {
    const { current, ar, ap } = report(
      source,
      l,
      w.id,
      "0001-01-01",
      "9999-12-31",
    );
    return { name: w.name, current, ar, ap };
  });
}
type Preview = Awaited<ReturnType<Repository["preview"]>>;
export function Migration() {
  const { b, save, notify, go, switchW, pending } = useApp();
  const [data, set] = useState<
    Preview & {
      summary: ReturnType<typeof inspectImport>;
      backup: Blob;
      key: string;
    }
  >();
  const [message, status] = useState(""),
    [loading, busy] = useState(false),
    [saved, mark] = useState(false);
  async function preview(upload?: File) {
    set(undefined);
    status("");
    mark(false);
    busy(true);
    try {
      const local = repository(false);
      if (
        !upload &&
        indexedDB.databases &&
        !(await indexedDB.databases()).some((d) => d.name === "daftari-owner")
      )
        throw Error("لا يوجد دفتر محلي في هذا المتصفح.");
      const file =
        upload ??
        new File(
          [await local.backup(await local.load())],
          "daftari-local.json",
        );
      const parsed = await local.preview(file);
      set({
        ...parsed,
        summary: inspectImport(parsed.book, b),
        backup: file,
        key: uid(),
      });
    } catch (err) {
      status(
        err instanceof Error && /^[\u0600-\u06ff]/.test(err.message)
          ? validMessage(err)
          : "تعذّر التحقق من النسخة أو مرفقاتها. لم يتم رفع أي بيانات.",
      );
    } finally {
      busy(false);
    }
  }
  return (
    <>
      <p className="quiet">
        المعاينة على هذا الجهاز فقط. لن تُحذف النسخة المحلية.
      </p>
      <Link on={() => void preview()}>معاينة دفتر هذا المتصفح</Link>
      <label className="field">
        استعادة نسخة
        <input
          disabled={loading || pending}
          type="file"
          accept=".json"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void preview(file);
            e.target.value = "";
          }}
        />
      </label>
      {loading && <p role="status">جارٍ فحص السجلات والمرفقات…</p>}
      {message && (
        <p role="alert" className="red">
          {message}
        </p>
      )}
      {data && (
        <>
          <Row
            title={data.book.profile.name}
            note={
              data.book.entries.length +
              " حركة · " +
              data.book.tasks.length +
              " مهمة · " +
              data.files.size +
              " مرفق"
            }
          />
          {data.summary.map((s, i) => (
            <Row
              key={i}
              title={s.name}
              note={
                "الرصيد " +
                format(s.current) +
                " · لنا " +
                format(s.ar) +
                " · علينا " +
                format(s.ap)
              }
            />
          ))}
          <p>
            تم فحص الروابط والتكرار. ستتم مطابقة الأرصدة والمخزون قبل اعتماد
            النقل.
          </p>
          <Link
            on={() => {
              download(data.backup, "daftari-before-import.json");
              mark(true);
            }}
          >
            تنزيل نسخة قبل النقل
          </Link>
          {saved && (
            <Link
              on={async () => {
                if (
                  !pending &&
                  confirm(
                    "أوافق على رفع السجلات والمرفقات المعروضة إلى دفتري المتصل. هل تريد المتابعة؟",
                  ) &&
                  (await save(
                    (copy) => Object.assign(copy, data.book, { rev: b.rev }),
                    { action: "استعادة نسخة", key: data.key },
                    data.files,
                    true,
                  ))
                ) {
                  switchW(
                    data.book.warehouses.find((x) => !x.archived)?.id || "",
                  );
                  go("home", {}, true);
                  notify(
                    "تمت المطابقة ونقل " +
                      data.book.entries.length +
                      " حركة و" +
                      data.files.size +
                      " مرفق. النسخة المحلية محفوظة.",
                  );
                }
              }}
            >
              تأكيد الاستعادة
            </Link>
          )}
        </>
      )}
    </>
  );
}
