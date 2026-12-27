import React, { useEffect, useMemo, useRef, useState } from "react";
import { ArrowUp, Warehouse } from "lucide-react";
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
import { scope, by, uid } from "./model";
import { examples, normalize, query } from "./query";
import { api } from "./api";
import type { Answer, Fallback } from "./chat";
export function SearchPage() {
  const { route } = useApp();
  return route.page === "ask" ? <Assistant /> : <Search />;
}
function Search() {
  const { b, w, go } = useApp(),
    [q, set] = useFilter("q", ""),
    text = normalize(q);
  const index = useMemo(
    () =>
      [
        ...b.contacts.map((x) => ({
          name: x.name,
          note: x.phone + " " + x.company,
          id: x.id,
          page: "contact",
        })),
        ...b.products.filter(scope(w)).map((x) => ({
          name: x.name,
          note: x.sku,
          id: x.id,
          page: "product",
        })),
        ...b.entries.filter(scope(w)).map((x) => ({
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
}

type AssistantMessage = {
  id: string;
  thread: string;
  question: string;
  response?: Answer;
  fallback?: Fallback["local"];
  failure?: string;
};

export function Assistant(props: { panel?: boolean }) {
  const { demo } = useApp();
  return demo ? (
    typeof navigator !== "undefined" && !navigator.onLine ? (
      <LocalAssistant {...props} />
    ) : (
      <RemoteAssistant {...props} demo />
    )
  ) : (
    <RemoteAssistant {...props} />
  );
}

function fallbackText(reason: Fallback["local"]) {
  switch (reason) {
    case "offline":
      return "تعذّر الاتصال بمزوّد الذكاء الاصطناعي. تحقّق من إعدادات الخادم ثم حاول مجدداً.";
    case "quota":
      return "وصل المساعد إلى حد الاستخدام المتاح اليوم. حاول بعد إعادة ضبط الحد.";
    case "private":
      return "احذف كلمات المرور ومفاتيح الوصول من السؤال، ثم حاول مجدداً.";
    case "unconfigured":
      return "مساعد الذكاء الاصطناعي غير مفعّل على الخادم.";
  }
}

function RemoteAssistant({
  panel = false,
  demo = false,
}: {
  panel?: boolean;
  demo?: boolean;
}) {
  const { b, w, go } = useApp();
  const [q, setQ] = useState("");
  const [thread] = useState(uid);
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [pending, setPending] = useState(false);
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [statusError, setStatusError] = useState("");
  const [decision, setDecision] = useState("");
  const body = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let live = true;
    void api
      .json<{ enabled: boolean }>(
        demo ? "/api/assistant/demo/status" : "/api/assistant/status",
      )
      .then(({ enabled }) => {
        if (live) setConfigured(enabled);
      })
      .catch((error: unknown) => {
        if (live)
          setStatusError(
            error instanceof Error
              ? error.message
              : "تعذّر التحقق من إعداد المساعد.",
          );
      });
    return () => {
      live = false;
    };
  }, [demo]);

  useEffect(() => {
    if (panel && body.current)
      body.current.scrollTo({
        top: body.current.scrollHeight,
        behavior: "smooth",
      });
  }, [messages, pending, panel]);

  async function submit(value: string) {
    const question = value.trim();
    if (!question || pending || configured === false) return;
    const id = uid();
    setQ("");
    setPending(true);
    setMessages((current) => [...current, { id, thread, question }]);
    try {
      const result = await api.json<Answer | Fallback>(
        demo ? "/api/assistant/demo/ask" : "/api/assistant/ask",
        demo ? { question } : { thread, id, question, scope: w || "" },
      );
      setMessages((current) =>
        current.map((message) =>
          message.id !== id
            ? message
            : "local" in result
              ? { ...message, fallback: result.local }
              : { ...message, response: result },
        ),
      );
    } catch (error) {
      setMessages((current) =>
        current.map((message) =>
          message.id === id
            ? {
                ...message,
                failure:
                  error instanceof Error
                    ? error.message
                    : "تعذّر إرسال السؤال.",
              }
            : message,
        ),
      );
    } finally {
      setPending(false);
    }
  }

  async function decide(
    message: AssistantMessage,
    index: number,
    key: string,
    action: "confirm" | "cancel",
  ) {
    const currentDecision = message.id + ":" + index;
    setDecision(currentDecision);
    try {
      const response = await api.json<Answer>("/api/assistant/decision", {
        thread: message.thread,
        id: message.id,
        index,
        key,
        action,
      });
      setMessages((current) =>
        current.map((item) =>
          item.id === message.id ? { ...item, response } : item,
        ),
      );
      if (action === "confirm")
        window.dispatchEvent(new Event("daftari-refresh-book"));
    } catch (error) {
      setMessages((current) =>
        current.map((item) =>
          item.id === message.id
            ? {
                ...item,
                failure:
                  error instanceof Error
                    ? error.message
                    : "تعذّر تحديث المسودة.",
              }
            : item,
        ),
      );
    } finally {
      setDecision("");
    }
  }

  const form = (
    <form
      aria-label="اسأل دفتري بالذكاء الاصطناعي"
      onSubmit={(event) => {
        event.preventDefault();
        void submit(q);
      }}
    >
      {panel ? (
        <>
          <input
            name="سؤال للمساعد"
            aria-label="سؤال للمساعد"
            placeholder="شو حاب تعرف أو تعمل؟"
            dir={q ? "auto" : "rtl"}
            autoComplete="off"
            enterKeyHint="send"
            maxLength={1500}
            value={q}
            onChange={(event) => setQ(event.target.value)}
          />
          <button
            type="submit"
            aria-label="إرسال السؤال"
            disabled={!q.trim() || pending || configured === false}
          >
            <ArrowUp />
          </button>
        </>
      ) : (
        <>
          <Field
            label="سؤال للمساعد"
            v={q}
            set={setQ}
            placeholder="شو حاب تعرف أو تعمل؟"
          />
          <Primary disabled={!q.trim() || pending || configured === false}>
            {pending ? "جاري الإرسال..." : "إرسال"}
          </Primary>
        </>
      )}
    </form>
  );

  return (
    <>
      {panel ? (
        <div className="ask-scope">
          <Warehouse /> <span>{wh(b, w)}</span> ·{" "}
          {demo ? "مساعد تجريبي بالذكاء الاصطناعي" : "مساعد الذكاء الاصطناعي"}
        </div>
      ) : (
        form
      )}
      <div ref={body} className={panel ? "ask-body" : undefined}>
        {statusError && (
          <p className="assistant-warning" role="alert">
            {statusError}
          </p>
        )}
        {configured === false && (
          <p className="assistant-warning" role="alert">
            {fallbackText("unconfigured")}
          </p>
        )}
        {!messages.length && configured !== false && (
          <>
            <p className="ask-start">
              {demo
                ? "هذه نسخة تجريبية تستخدم بيانات عينة فقط. لن تُحفظ أي تغييرات."
                : "اسأل عن الدفتر أو اطلب تجهيز مسودة. لن تُحفظ أي حركة إلا بعد تأكيدك."}
            </p>
            <Heading>أسئلة مقترحة</Heading>
            {examples.map((example) => (
              <Row
                key={example}
                title={example}
                on={() => void submit(example)}
              />
            ))}
          </>
        )}
        {messages.map((message) => (
          <article className="assistant-turn" key={message.id}>
            <p className="assistant-question" dir="auto">
              {message.question}
            </p>
            {message.failure && (
              <p className="assistant-warning" role="alert">
                {message.failure}
              </p>
            )}
            {message.fallback && (
              <p className="assistant-warning" role="status">
                {fallbackText(message.fallback)}
              </p>
            )}
            {message.response?.parts.map((part, index) => (
              <div className="assistant-response" key={index}>
                <p>{part.text}</p>
                {part.links.map((link) => (
                  <Row
                    key={link.page + link.id}
                    title={link.label}
                    arrow
                    on={() =>
                      go(link.page, { id: link.id, w: link.w })
                    }
                  />
                ))}
                {part.suggestion && (
                  <Row
                    title={part.suggestion}
                    on={() => void submit(part.suggestion!)}
                  />
                )}
                {part.draft?.state === "pending" ? (
                  <div className="assistant-actions">
                    <strong>{part.draft.target.label}</strong>
                    <button
                      type="button"
                      disabled={decision === message.id + ":" + index}
                      onClick={() =>
                        void decide(
                          message,
                          index,
                          part.draft!.key,
                          "confirm",
                        )
                      }
                    >
                      {decision === message.id + ":" + index
                        ? "جاري التأكيد..."
                        : "تأكيد المسودة"}
                    </button>
                    <button
                      type="button"
                      disabled={decision === message.id + ":" + index}
                      onClick={() =>
                        void decide(
                          message,
                          index,
                          part.draft!.key,
                          "cancel",
                        )
                      }
                    >
                      إلغاء
                    </button>
                  </div>
                ) : (
                  part.draft && (
                    <p className="assistant-draft-state">
                      {part.draft.state === "confirm"
                        ? "تم تأكيد المسودة."
                        : "تم إلغاء المسودة."}
                    </p>
                  )
                )}
              </div>
            ))}
          </article>
        ))}
        {pending && (
          <p className="ask-start" role="status">
            جاري تحليل سؤالك...
          </p>
        )}
      </div>
      {panel && form}
    </>
  );
}

function LocalAssistant({ panel = false }: { panel?: boolean }) {
  const { b, w, l, go } = useApp(),
    [q, set] = useFilter("askInput", ""),
    [s, ask] = useFilter("ask", ""),
    [choice, pick] = useFilter("askChoice", ""),
    body = useRef<HTMLDivElement>(null);
  const result = useMemo(
    () => (s ? query(b, l, w, s, choice) : null),
    [b, l, w, s, choice],
  );
  function submit(value: string) {
    const question = value.trim();
    if (!question) return;
    pick("");
    ask(question);
    set(panel ? "" : question);
    if (panel) body.current?.scrollTo(0, 0);
  }
  const form = (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit(q);
      }}
    >
      {panel ? (
        <>
          <input
            name="بحث محلي"
            aria-label="بحث محلي"
            placeholder="شو حاب تعرف؟"
            dir={q ? "auto" : "rtl"}
            autoComplete="off"
            enterKeyHint="send"
            value={q}
            onChange={(e) => set(e.target.value)}
          />
          <button type="submit" aria-label="بحث" disabled={!q.trim()}>
            <ArrowUp />
          </button>
        </>
      ) : (
        <>
          <Field label="بحث محلي" v={q} set={set} placeholder="شو حاب تعرف؟" />
          <Primary>بحث</Primary>
        </>
      )}
    </form>
  );
  return (
    <>
      {panel ? (
        <div className="ask-scope">
          <Warehouse /> <span>{wh(b, w)}</span> · بحث محلي
        </div>
      ) : (
        form
      )}
      <div ref={body} className={panel ? "ask-body" : undefined}>
        {panel && !result && !b.profile.suggest && (
          <p className="ask-start">
            اكتب سؤالك عن الرصيد أو الفواتير أو المواعيد في هذا الدفتر.
          </p>
        )}
        {result && (
          <div className="ask-answer" key={s + choice} aria-live="polite">
            {panel && <strong dir="auto">{s}</strong>}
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
          </div>
        )}
        {(b.profile.suggest || result?.unsupported) && (
          <>
            <Heading>أسئلة مقترحة</Heading>
            {examples.map((x) => (
              <Row key={x} title={x} on={() => submit(x)} />
            ))}
          </>
        )}
        <Link on={() => go("entry", { kind: "sale", w })}>تحضير مسودة بيع</Link>
      </div>
      {panel && form}
    </>
  );
}
