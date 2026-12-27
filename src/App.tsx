"use client";
import React, {
  useEffect,
  useLayoutEffect,
  useState,
  useRef,
  useMemo,
} from "react";
import {
  Warehouse,
  MessageCircleMore,
  LogOut,
  ChevronLeft,
  House,
  BookOpen,
  Plus,
  CalendarDays,
  Menu,
  ChevronDown,
  ArrowRight,
  ArrowDownLeft,
  ArrowUpRight,
  Receipt,
  FilePlus,
  Files,
  Camera,
  Check,
  Search,
} from "lucide-react";
import { Book, today, month, end, shift, kinds, active, Kind } from "./model";
import { ledger, report } from "./accounting";
import { Remote, authoritative } from "./remote";
import { Login } from "./Login";
import { AccessError, api } from "./api";
import { uid } from "./model";
import { repository } from "./repository";
import {
  AppContext,
  Context,
  Route,
  useApp,
  Field,
  Row,
  Primary,
  Range,
  wh,
  Link,
  Directory,
  validMessage,
} from "./ui";
import { Brand } from "./Studio";
import { Finance } from "./Finance";
import { Settings, Setup } from "./Settings";
import { EntryForm } from "./EntryForm";
import { Planner, Alerts } from "./Planner";
import { Documents } from "./Documents";
import { Assistant, SearchPage } from "./Search";
const destinations = [
  ["home", "الرئيسية", House],
  ["accounts", "الحسابات", BookOpen],
  ["add", "إضافة", Plus],
  ["manager", "يومي", CalendarDays],
  ["more", "المزيد", Menu],
] as const;
const titles: Record<string, string> = {
  accounts: "الحسابات",
  manager: "يومي",
  more: "المزيد",
  cash: "الصندوق",
  debts: "الذمم",
  sale: "المبيعات",
  buy: "المشتريات",
  expense: "المصاريف",
  reports: "التقارير",
  projection: "المتاح بعد سداد المستحقات",
  detail: "تفاصيل الحركة",
  contact: "كشف حساب",
  review: "مراجعة الحركات",
  admin: "الإدارة",
  warehouses: "المستودعات والمخزون",
  warehouse: "المخزون",
  product: "بطاقة الصنف",
  companies: "الشركات والمستندات",
  documents: "مركز المستندات",
  document: "إعداد المستند",
  preview: "معاينة المستند",
  capture: "تصوير فاتورة",
  search: "البحث",
  ask: "اسأل دفتري",
  task: "الموعد والمهمة",
  contacts: "الشركات والأشخاص",
  audit: "سجل التعديلات",
  backup: "النسخ الاحتياطي",
  settings: "الإعدادات",
  success: "تم الحفظ",
  correct: "تصحيح الحركة",
  accountList: "حسابات الدفع",
  opening: "الأرصدة الافتتاحية",
  edit: "تعديل البيانات",
  files: "المرفقات",
};
const paths = (p: string) =>
  ["manager", "admin"].includes(p) ? "/" + p + "/" : "/";
export default function App() {
  const [mode, setMode] = useState<"demo" | "owner" | "login">();
  useEffect(() => {
    const test = new URLSearchParams(location.search).has("demo");
    if (test) {
      setMode("demo");
      return;
    }
    let checking = true;
    void api.json<{ hasSession: boolean }>("/auth/status").then(
      ({ hasSession }) => {
        if (checking) setMode(hasSession ? "owner" : "login");
      },
      () => {
        // The protected load handles network errors and older deployments.
        if (checking) setMode("owner");
      },
    );
    const logout = () => {
      checking = false;
      document.title = "دفتري";
      setMode("login");
    };
    window.addEventListener("daftari-logout", logout);
    return () => {
      checking = false;
      window.removeEventListener("daftari-logout", logout);
    };
  }, []);
  if (!mode)
    return (
      <main className="loader">
        <Brand />
      </main>
    );
  if (mode === "login") return <Login ready={() => setMode("owner")} />;
  return <Workspace demo={mode === "demo"} />;
}
function Workspace({ demo }: { demo: boolean }) {
  const [direction, move] = useState("enter");
  const [b, setBook] = useState<Book>(),
    [attempt, reload] = useState(0),
    [w, setW] = useState(""),
    [route, setRoute] = useState<Route>({ page: "home" }),
    [error, setError] = useState(""),
    [toast, setToast] = useState(""),
    [hidden, hide] = useState(false),
    [pending, busy] = useState(false),
    [modal, setModal] = useState(""),
    [dates, setDates] = useState([month(), end()]),
    [clock, tick] = useState("");
  const repo = useMemo(() => (demo ? repository(true) : new Remote()), [demo]),
    dirty = useRef(false),
    reviewBack = useRef<(() => void) | null>(null),
    returning = useRef(false),
    saving = useRef(false),
    retry = useRef<() => void>(null),
    top = useRef<HTMLElement>(null),
    invoker = useRef<HTMLElement>(null);
  useEffect(() => {
    if (b) document.title = b.profile.title;
  }, [b]);
  const [from, to] = dates;
  const l = useMemo(
      () => b && (authoritative(b) ?? ledger(b)),
      [b, clock.slice(0, 10)],
    ),
    r = useMemo(() => b && l && report(b, l, w, from, to), [b, l, w, from, to]);
  useEffect(() => {
    let live = true;
    setError("");
    const page = location.pathname.split("/")[1] || "home",
      initial = {
        page: page === "admin" || page === "manager" ? page : "home",
      };
    setRoute(initial);
    history.scrollRestoration = "manual";
    history.replaceState(
      { ...history.state, app: initial, depth: 0, modal: "", y: 0 },
      "",
    );
    repo
      .load()
      .then((data) => {
        if (!live) return;
        setBook(data);
        setW(active(data.warehouses)[0]?.id || "");
      })
      .catch((err) => {
        if (live && !(err instanceof AccessError))
          setError(demo ? "تعذّر فتح الدفتر التجريبي" : validMessage(err));
      });
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator)
      navigator.serviceWorker
        .register("/sw.js")
        .catch(() => setToast("تعذّر تجهيز وضع دون اتصال"));
    const refresh = () => tick(today() + " " + Date.now());
    const timer = setInterval(refresh, 30000);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    let last = 0,
      travel = 0,
      frame = 0;
    const scroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const y = Math.max(
            0,
            Math.min(
              scrollY,
              document.documentElement.scrollHeight - innerHeight,
            ),
          ),
          delta = y - last;
        last = y;
        if (delta * travel < 0) travel = 0;
        travel += delta;
        if (y <= 1 || travel < -10) top.current?.classList.remove("away");
        else if (travel > 24 && y > 24) top.current?.classList.add("away");
      });
    };
    const resize = () => {
      const v = visualViewport;
      if (v) {
        document.documentElement.style.setProperty("--vh", v.height + "px");
        document.documentElement.style.setProperty(
          "--kb",
          Math.max(0, innerHeight - v.height - v.offsetTop) + "px",
        );
      }
    };
    resize();
    visualViewport?.addEventListener("resize", resize);
    visualViewport?.addEventListener("scroll", resize);
    addEventListener("scroll", scroll, { passive: true });
    function unload(e: BeforeUnloadEvent) {
      if (dirty.current) {
        e.preventDefault();
        e.returnValue = true;
      }
    }
    addEventListener("beforeunload", unload);
    return () => {
      live = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
      removeEventListener("scroll", scroll);
      removeEventListener("beforeunload", unload);
      visualViewport?.removeEventListener("resize", resize);
      visualViewport?.removeEventListener("scroll", resize);
    };
  }, [repo, attempt]);
  useEffect(() => {
    if (!(repo instanceof Remote) || !b) return;
    let activeRequest = false,
      alive = true;
    const sync = async () => {
      if (!alive || document.hidden || saving.current || activeRequest) return;
      activeRequest = true;
      try {
        const fresh = await repo.poll(b.rev);
        if (!fresh || !alive || saving.current || repo.current !== b) return;
        if (dirty.current || reviewBack.current) {
          setError("تغيّر الدفتر على جهاز آخر. أغلق النموذج لمراجعة التحديث.");
          return;
        }
        setBook(repo.accept(fresh));
        if (w && !active(fresh.warehouses).some((x) => x.id === w))
          setW(active(fresh.warehouses)[0]?.id || "");
        setError("");
      } catch {
        if (alive) setToast("تعذّرت المزامنة. قد لا تكون الأرصدة محدّثة.");
      } finally {
        activeRequest = false;
      }
    };
    const timer = setInterval(sync, 30000);
    window.addEventListener("online", sync);
    window.addEventListener("daftari-refresh-book", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      alive = false;
      clearInterval(timer);
      window.removeEventListener("online", sync);
      window.removeEventListener("daftari-refresh-book", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [repo, b, w]);
  useEffect(() => {
    const pop = () => {
      if (returning.current) {
        returning.current = false;
        return;
      }
      if (reviewBack.current) {
        reviewBack.current();
        returning.current = true;
        history.forward();
        return;
      }
      const s = history.state;
      if (!s?.app) return;
      if (
        !modal &&
        dirty.current &&
        !confirm("مغادرة النموذج وإلغاء التغييرات؟")
      ) {
        returning.current = true;
        history.forward();
        return;
      }
      if (!modal) dirty.current = false;
      setModal(s.modal || "");
      if (!modal) move("return");
      setRoute(s.app);
      setError("");
      top.current?.classList.remove("away");
      requestAnimationFrame(() => {
        window.scrollTo(0, s.y || 0);
        if (modal) invoker.current?.focus({ preventScroll: true });
      });
    };
    addEventListener("popstate", pop);
    return () => removeEventListener("popstate", pop);
  }, [modal]);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(""), 4000);
    return () => clearTimeout(id);
  }, [toast]);
  function remember() {
    history.replaceState({ ...history.state, y: scrollY }, "");
  }
  const go: Context["go"] = (page, params = {}, replace = false) => {
    if (dirty.current && !confirm("مغادرة النموذج وإلغاء التغييرات؟")) return;
    dirty.current = false;
    setError("");
    const next = { page, ...params };
    if (!modal) remember();
    const swap = (!!modal && modal !== "ask") || replace;
    history[swap ? "replaceState" : "pushState"](
      {
        ...history.state,
        app: next,
        modal: "",
        filters: {},
        depth: (history.state.depth || 0) + (swap ? 0 : 1),
        y: 0,
      },
      "",
      paths(page) + (demo ? "?demo" : ""),
    );
    const before = destinations.findIndex((t) => t[0] === route.page),
      after = destinations.findIndex((t) => t[0] === page);
    move(
      before >= 0 && after >= 0
        ? after > before
          ? "next"
          : "previous"
        : "enter",
    );
    setRoute(next);
    setModal("");
    top.current?.classList.remove("away");
    window.scrollTo(0, 0);
  };
  const back = () =>
    reviewBack.current
      ? reviewBack.current()
      : history.state?.depth
        ? history.back()
        : go("home", {}, true);
  function sheet(name: string) {
    if (!modal) {
      invoker.current = document.activeElement as HTMLElement;
      remember();
    }
    history[modal ? "replaceState" : "pushState"](
      {
        ...history.state,
        modal: name,
        depth: history.state.depth + (modal ? 0 : 1),
      },
      "",
    );
    setModal(name);
  }
  const save: Context["save"] = async (fn, c, files, restore, keepDraft) => {
    if (!b || saving.current) return false;
    c = { ...c, key: c.key || uid() };
    saving.current = true;
    busy(true);
    setError("");
    try {
      const copy = structuredClone(b);
      fn(copy);
      const next = await repo.save(copy, c, files, restore);
      setBook(next);
      if (!keepDraft && (!files || restore)) dirty.current = false;
      return true;
    } catch (err) {
      setError(validMessage(err));
      retry.current = () => {
        void save(fn, c, files, restore, keepDraft).then((ok) => {
          if (ok && !keepDraft) go("home", {}, true);
        });
      };
      return false;
    } finally {
      saving.current = false;
      busy(false);
    }
  };
  if (!b || !r || !l)
    return (
      <main role="status" className="loader">
        <Brand />
        {error || "—"}
        {error && <Link on={() => reload((x) => x + 1)}>إعادة المحاولة</Link>}
      </main>
    );
  const page = route.page,
    setup = !b.warehouses.length;

  const editor = [
    "entry",
    "edit",
    "task",
    "document",
    "capture",
    "settings",
    "correct",
  ].includes(page);
  const selected = destinations.some((a) => a[0] === page)
    ? page
    : [
          "cash",
          "debts",
          "sale",
          "buy",
          "expense",
          "reports",
          "projection",
          "success",
          "detail",
          "contact",
        ].includes(page)
      ? "accounts"
      : page === "task"
        ? "manager"
        : "more";
  const value: Context = {
    b,
    l,
    r,
    w,
    from,
    to,
    repo,
    route,
    demo,
    hidden,
    pending,
    go,
    back,
    sheet,
    save,
    dirty,
    reviewBack,
    switchW: (id) => {
      setW(id);
      history.replaceState({ ...history.state, filters: {} }, "");
      if (["warehouse", "product"].includes(page) && modal)
        go(id ? "warehouse" : "warehouses", { id, w: id }, true);
    },
    privacy: () => hide(!hidden),
    period: (a, c) => setDates([a, c]),
    notify: setToast,
  };
  const title = page === "entry" ? kinds[route.kind as Kind] : titles[page];
  return (
    <AppContext.Provider value={value}>
      <div
        data-page={setup ? "setup" : page}
        data-motion={direction}
        className={"shell " + (editor || setup ? "editing" : "")}
      >
        {!setup && (
          <header inert={!!modal} ref={top}>
            <div className="bar">
              {page !== "home" && (
                <button aria-label="رجوع" className="icon" onClick={back}>
                  <ArrowRight />
                </button>
              )}
              <button
                className="warehouse"
                disabled={editor}
                onClick={() => sheet("warehouse")}
              >
                <Warehouse />
                <span>{wh(b, editor ? (route.w ?? w) : w)}</span>
                {!editor && <ChevronDown size={18} />}
              </button>
              {page === "home" ||
              ["cash", "reports", "buy", "sale", "expense"].includes(page) ? (
                <button className="period" onClick={() => sheet("period")}>
                  <CalendarDays />
                  {from === month() && to === end() ? (
                    "هذا الشهر"
                  ) : (
                    <bdi>{from.slice(0, 7)}</bdi>
                  )}
                  <ChevronDown size={16} />
                </button>
              ) : (
                !editor && (
                  <button
                    aria-label="بحث"
                    className="icon"
                    onClick={() => go("search")}
                  >
                    <Search />
                  </button>
                )
              )}
              {demo && (
                <button
                  className="demo"
                  aria-label="بيانات تجريبية · خروج"
                  onClick={() => location.assign("/")}
                >
                  <span>تجريبي</span>
                  <LogOut />
                </button>
              )}
            </div>
          </header>
        )}
        <main inert={!!modal} key={JSON.stringify(route) + (editor ? "" : w)}>
          {setup ? (
            <Setup />
          ) : (
            <>
              {title && <h1 className="view-title">{title}</h1>}
              <Screen />
            </>
          )}
        </main>
        {!editor && !setup && (
          <nav inert={!!modal} aria-label="التنقل الرئيسي">
            <div className="nav-logo">
              <Brand name={b.profile.title} />
            </div>
            <div
              className="nav-items"
              style={
                {
                  "--tab": destinations.findIndex(([id]) => selected === id),
                } as React.CSSProperties
              }
            >
              <span aria-hidden="true" className="nav-indicator" />
              {destinations.map(([id, label, Icon]) => (
                <button
                  key={id}
                  aria-current={selected === id ? "page" : undefined}
                  aria-expanded={id === "add" ? modal === "add" : undefined}
                  aria-label={label}
                  onClick={() => (id === "add" ? sheet("add") : go(id))}
                >
                  {id === "add" ? (
                    <span className="plus">
                      <Icon />
                      <span>إضافة</span>
                    </span>
                  ) : (
                    <>
                      <Icon />
                      <span>{label}</span>
                    </>
                  )}
                </button>
              ))}
            </div>
          </nav>
        )}
        {!setup && !editor && !["ask", "preview"].includes(page) && (
          <button
            type="button"
            className="ask-launcher"
            aria-label={page === "more" ? "فتح اسأل دفتري" : "اسأل دفتري"}
            aria-haspopup="dialog"
            aria-expanded={modal === "ask"}
            inert={!!modal}
            onClick={(e) => {
              e.currentTarget.focus({ preventScroll: true });
              sheet("ask");
            }}
          >
            <MessageCircleMore aria-hidden="true" />
            <span aria-hidden="true">اسأل دفتري</span>
          </button>
        )}
        {modal && <Sheet type={modal} />}
        {toast && (
          <div className="toast" role="status">
            {toast}
          </div>
        )}
        {error && (
          <div className="toast error" role="alert">
            {error}{" "}
            {error.startsWith("تعذّر") && (
              <Link on={() => retry.current?.()}>إعادة المحاولة</Link>
            )}
            <Link on={() => setError("")}>إغلاق</Link>
          </div>
        )}
        {!setup && <Alerts modal={modal} />}
      </div>
    </AppContext.Provider>
  );
}
function Screen() {
  const { route, go } = useApp();
  switch (route.page) {
    case "accounts":
      return (
        <Directory
          items={[
            ["الصندوق", "cash"],
            ["الذمم", "debts"],
            ["المشتريات", "buy"],
            ["المبيعات", "sale"],
            ["المصاريف", "expense"],
            ["التقارير", "reports"],
          ]}
        />
      );
    case "more":
      return (
        <Directory
          items={[
            ["المستودعات والمخزون", "warehouses"],
            ["الشركات والمستندات", "companies"],
            ["اسأل دفتري", "ask"],
            ["الإدارة", "admin"],
            ["البحث", "search"],
          ]}
        />
      );
    case "companies":
      return (
        <Directory
          items={[
            ["الشركات والأشخاص", "contacts"],
            ["مركز المستندات", "documents"],
            ["تصوير فاتورة", "capture"],
            ["المرفقات", "files"],
          ]}
        />
      );
    case "entry":
      return <EntryForm />;
    case "manager":
    case "task":
      return <Planner />;
    case "documents":
    case "document":
    case "preview":
    case "capture":
    case "files":
      return <Documents />;
    case "ask":
    case "search":
      return <SearchPage />;
    case "success":
      return (
        <>
          <div className="success-art" aria-hidden="true">
            <svg viewBox="0 0 100 100">
              <circle cx="50" cy="50" r="43" pathLength="1" />
              <path pathLength="1" d="M29 51l14 14 30-31" />
            </svg>
          </div>
          <p role="status">
            تم تسجيل{" "}
            {route.kind === "sale" || route.kind === "buy"
              ? "الفاتورة"
              : "الحركة"}{" "}
            بنجاح
          </p>
          <Primary on={() => go("detail", { id: route.id }, true)}>
            {["sale", "buy"].includes(route.kind || "")
              ? "عرض الفاتورة"
              : "عرض الحركة"}
          </Primary>
          <Link on={() => go("home")}>الرئيسية</Link>
        </>
      );
    case "home":
    case "cash":
    case "debts":
    case "buy":
    case "sale":
    case "expense":
    case "detail":
    case "contact":
    case "reports":
    case "projection":
    case "review":
    case "correct":
      return <Finance />;
    default:
      return <Settings />;
  }
}
function Sheet({ type }: { type: string }) {
  const { b, w, go, back, from, to, period, switchW } = useApp(),
    [search, set] = useState(""),
    [range, dates] = useState([from, to]),
    dialog = useRef<HTMLDialogElement>(null),
    drag = useRef<{ id: number; y: number; start: number } | null>(null),
    closing = useRef(false);

  function dismiss() {
    const node = dialog.current;
    if (!node || closing.current) return;
    closing.current = true;
    if (
      matchMedia("(prefers-reduced-motion: reduce)").matches ||
      !node.animate
    ) {
      back();
      return;
    }
    node.classList.add("leaving");
    const exit = node.animate(
      [
        { transform: getComputedStyle(node).transform, opacity: 1 },
        {
          transform: matchMedia("(min-width: 900px)").matches
            ? "translateY(18px) scale(.96)"
            : "translateY(100%)",
          opacity: 0,
        },
      ],
      { duration: 180, easing: "cubic-bezier(.32,0,.55,1)", fill: "forwards" },
    );
    exit.onfinish = () => {
      if (node.isConnected) back();
    };
  }
  function move(e: React.PointerEvent) {
    const node = dialog.current,
      start = drag.current;
    if (!node || !start || start.id !== e.pointerId) return;
    node.style.transform =
      "translateY(" + Math.max(0, e.clientY - start.y) + "px)";
  }
  function release(e: React.PointerEvent) {
    const node = dialog.current,
      start = drag.current;
    if (!node || !start || start.id !== e.pointerId) return;
    drag.current = null;
    const distance = e.clientY - start.y;
    if (
      e.type === "pointerup" &&
      (distance > 86 ||
        (distance > 28 && distance / (e.timeStamp - start.start) > 0.5))
    ) {
      dismiss();
    } else {
      node.style.removeProperty("transition");
      node.style.removeProperty("transform");
    }
  }
  useLayoutEffect(() => {
    const d = dialog.current!;
    d.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
      d.close();
    };
  }, []);
  const actions = [
    ["in", "قبض", ArrowDownLeft],
    ["out", "دفع", ArrowUpRight],
    ["expense", "مصروف", Receipt],
    ["sale", "فاتورة بيع", FilePlus],
    ["buy", "فاتورة شراء", Files],
    ["capture", "تصوير فاتورة", Camera],
  ] as const;
  function apply(a: string, c: string) {
    period(a, c);
    back();
  }
  const title =
    type === "ask"
      ? "اسأل دفتري"
      : type === "add"
        ? "إضافة"
        : type === "warehouse"
          ? "المستودعات"
          : "الفترة";
  return (
    <dialog
      className={type === "ask" ? "ask-panel" : undefined}
      aria-label={title}
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        dismiss();
      }}
      onClick={(e) => {
        if (e.target === dialog.current) dismiss();
      }}
    >
      <section>
        <div className="heading">
          <h2>
            {type === "ask" && <MessageCircleMore aria-hidden="true" />}
            {title}
          </h2>
          <span
            className="sheet-grip"
            aria-hidden="true"
            onPointerDown={(e) => {
              if (
                !e.isPrimary ||
                e.button !== 0 ||
                closing.current ||
                !dialog.current
              )
                return;
              e.currentTarget.setPointerCapture(e.pointerId);
              dialog.current.style.transition = "none";
              drag.current = {
                id: e.pointerId,
                y: e.clientY,
                start: e.timeStamp,
              };
            }}
            onPointerMove={move}
            onPointerUp={release}
            onPointerCancel={release}
            onLostPointerCapture={release}
          />
          <Link on={dismiss}>إغلاق</Link>
        </div>
        {type === "ask" ? (
          <Assistant panel />
        ) : type === "add" ? (
          actions.map(([k, label, I]) => (
            <button
              key={k}
              className={"quick " + (k === "sale" ? "divide" : "")}
              onClick={() =>
                go(k === "capture" ? "capture" : "entry", { kind: k, w })
              }
            >
              <span className={"symbol " + k}>
                <I />
              </span>
              {label}
              <ChevronLeft />
            </button>
          ))
        ) : type === "warehouse" ? (
          <>
            <Field label="بحث عن مستودع" type="search" v={search} set={set} />
            {[
              { id: "", name: "كل المستودعات", activity: "" },
              ...active(b.warehouses).filter((t) =>
                (t.name + t.activity).includes(search),
              ),
            ].map((t) => (
              <Row
                key={t.id}
                title={t.name}
                icon={<Warehouse />}
                cls={t.id === w ? "picked" : ""}
                note={t.activity}
                end={t.id === w && <Check />}
                on={() => {
                  switchW(t.id);
                  if (history.state.modal) back();
                }}
              />
            ))}
            <Link on={() => go("edit", { kind: "warehouse" })}>
              إضافة مستودع
            </Link>
          </>
        ) : (
          <>
            <Row title="هذا الشهر" on={() => apply(month(), end())} />
            <Row
              title="الشهر الماضي"
              on={() => apply(shift(month(), 0, -1), shift(month(), -1))}
            />
            <Row title="اليوم" on={() => apply(today(), today())} />
            <Range a={range[0]} b={range[1]} set={(a, c) => dates([a, c])} />
            <Primary
              disabled={range[0] > range[1]}
              on={() => apply(range[0], range[1])}
            >
              تطبيق الفترة
            </Primary>
          </>
        )}
      </section>
    </dialog>
  );
}
