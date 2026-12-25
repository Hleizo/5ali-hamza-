import React, { useMemo } from "react";
import {
  useApp,
  useFilter,
  Money,
  Row,
  EntryRow,
  Link,
  Field,
  Primary,
  Empty,
  Pager,
  wh,
  Heading,
} from "./ui";
import { scope, by } from "./model";
import { examples, normalize, query } from "./query";
export function SearchPage() {
  const { b, w, l, go, route } = useApp(),
    [q, set] = useFilter("q", ""),
    [s, ask] = useFilter("ask", ""),
    [choice, pick] = useFilter("choice", ""),
    text = normalize(q);
  const result = useMemo(
    () => (s ? query(b, l, w, s, choice) : null),
    [b, l, w, s, choice],
  );
  const index = useMemo(
    () =>
      [
        ...b.contacts.map((x) => ({
          name: x.name,
          note: x.phone + " " + x.company,
          id: x.id,
          page: "contact",
        })),
        ...b.products
          .filter(scope(w))
          .map((x) => ({
            name: x.name,
            note: x.sku,
            id: x.id,
            page: "product",
          })),
        ...b.entries
          .filter(scope(w))
          .map((x) => ({
            name: x.ref,
            note:
              x.external +
              " " +
              x.lines.map((x) => x.name).join(" ") +
              " " +
              (by(b.contacts, x.contact)?.name || ""),
            id: x.id,
            page: "detail",
          })),
      ].map((x) => ({ ...x, key: normalize(x.name + " " + x.note) })),
    [b, w],
  );
  if (route.page === "search")
    return (
      <>
        <Field
          label="اسم أو رقم فاتورة أو صنف"
          type="search"
          auto
          v={q}
          set={set}
        />
        <Pager
          list={index.filter((x) => x.key.includes(text))}
          render={(x) => (
            <Row
              key={x.id}
              title={<bdi>{x.name}</bdi>}
              note={x.note}
              on={() => go(x.page, { id: x.id })}
            />
          )}
        />
      </>
    );
  return (
    <>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          pick("");
          ask(q.trim());
        }}
      >
        <Field label="بحث محلي" v={q} set={set} placeholder="شو حاب تعرف؟" />
        <Primary>بحث</Primary>
      </form>
      {result && (
        <>
          <p>
            {wh(b, result.w)} ·{" "}
            <bdi>
              {result.a} — {result.z}
            </bdi>
          </p>
          <h2>{result.title}</h2>
          {result.choices.map((x) => (
            <Row
              key={x}
              title={x}
              on={() => {
                pick(x);
              }}
            />
          ))}
          {result.figures.map(([title, n], i) => (
            <Row key={i} title={title} end={<Money n={n} />} />
          ))}
          {result.tasks.map((t) => (
            <Row
              key={t.id}
              title={t.title}
              note={t.date + " " + t.time}
              on={() => go("task", { id: t.id, w: t.w })}
            />
          ))}
          {result.products.map((p) => (
            <Row
              key={p.id}
              title={p.name}
              end={(l.stock.get(p.id)?.qty || 0) + " " + p.unit}
              on={() => go("product", { id: p.id })}
            />
          ))}
          {result.contacts.map((c) => (
            <Row
              key={c.id}
              title={c.name}
              on={() => go("contact", { id: c.id })}
            />
          ))}
          {result.files.map((f) => (
            <Row
              key={f.id}
              title={f.name}
              on={() => go("files", { id: f.id })}
            />
          ))}
          {!!result.entries.length && (
            <Pager
              list={result.entries}
              render={(e) => (
                <EntryRow key={e.id} e={e} asDebt={result.outstanding} />
              )}
            />
          )}
          {!result.unsupported &&
            ![
              result.entries,
              result.tasks,
              result.products,
              result.contacts,
              result.files,
              result.choices,
            ].some((a) => a.length) && <Empty>ما في سجلات مطابقة</Empty>}
        </>
      )}
      {(b.profile.suggest || result?.unsupported) && (
        <>
          <Heading>أسئلة مقترحة</Heading>
          {examples.map((x) => (
            <Row
              key={x}
              title={x}
              on={() => {
                pick("");
                set(x);
                ask(x);
              }}
            />
          ))}
        </>
      )}
      <Link on={() => go("entry", { kind: "sale", w })}>تحضير مسودة بيع</Link>
    </>
  );
}
