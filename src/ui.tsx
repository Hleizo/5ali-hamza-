import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  ReactNode as N,
} from "react";
import { Book, Entry, Kind, by, format, kinds, today } from "./model";
import { Ledger, Report, state, due } from "./accounting";
import { Change, Repository } from "./repository";
import {
  ChevronLeft,
  ArrowDownLeft,
  ArrowUpRight,
  FileText,
  Files,
  ArrowLeftRight,
  PackageOpen,
  Truck,
  ReceiptText,
  Wallet,
  Layers,
  BookOpen,
  ShoppingBag,
  Store,
  ChartNoAxesCombined,
  Warehouse,
  UsersRound,
  MessagesSquare,
  SlidersHorizontal,
  Search,
  ScanLine,
  Paperclip,
  FileClock,
  LockKeyhole,
  History,
  DatabaseBackup,
  Building2,
  Percent,
  BellRing,
  Landmark,
  ListChecks,
  LoaderCircle,
  FolderOpen,
  type LucideIcon,
} from "lucide-react";
export type Route = {
  page: string;
  id?: string;
  kind?: string;
  w?: string;
  contact?: string;
  invoice?: string;
  file?: string;
  source?: string;
  tab?: string;
  date?: string;
  filter?: string;
};
export type Mutate = (b: Book) => void;
export interface Context {
  b: Book;
  l: Ledger;
  r: Report;
  w: string;
  from: string;
  to: string;
  repo: Repository;
  route: Route;
  demo: boolean;
  hidden: boolean;
  pending: boolean;
  go: (page: string, params?: Omit<Route, "page">, replace?: boolean) => void;
  back: () => void;
  switchW: (id: string) => void;
  sheet: (name: string) => void;
  privacy: () => void;
  period: (a: string, b: string) => void;
  save: (
    mutation: Mutate,
    c: Change,
    files?: Map<string, Blob>,
    restore?: boolean,
    keepDraft?: boolean,
  ) => Promise<boolean>;
  notify: (s: string) => void;
  dirty: React.MutableRefObject<boolean>;
  reviewBack: React.RefObject<(() => void) | null>;
}
export const AppContext = createContext<Context>(null!);
export const useApp = () => useContext(AppContext);
export function Money({
  n,
  signed = false,
  big = false,
}: {
  n: number;
  signed?: boolean;
  big?: boolean;
}) {
  const { hidden } = useApp(),
    s = (signed && n > 0 ? "+" : "") + format(n);
  return (
    <span
      dir="ltr"
      className={
        "money " +
        (big ? "big " : "") +
        (signed && n > 0 ? "green " : "") +
        (hidden ? "masked" : "")
      }
      aria-label={hidden ? "المبلغ مخفي" : undefined}
      style={{ "--length": s.length } as React.CSSProperties}
    >
      <bdi aria-hidden={hidden}>{s}</bdi>{" "}
      <small dir="rtl" aria-hidden={hidden}>
        د.أ
      </small>
    </span>
  );
}
export function Row({
  title,
  note,
  end,
  on,
  arrow = false,
  cls = "",
  icon,
}: {
  icon?: N;
  title: N;
  note?: N;
  end?: N;
  on?: () => void;
  arrow?: boolean;
  cls?: string;
}) {
  const body = (
    <>
      {icon && <span className="symbol">{icon}</span>}
      <span className="rowtext">
        <span>{title}</span>
        {note && <small>{note}</small>}
      </span>
      {end != null && <span className="rowend">{end}</span>}
      {arrow && <ChevronLeft />}
    </>
  );
  const className = "row " + (note ? "tall " : "") + cls;
  return on ? (
    <button type="button" className={className} onClick={on}>
      {body}
    </button>
  ) : (
    <div className={className}>{body}</div>
  );
}
export function Heading({ children, action }: { children: N; action?: N }) {
  return (
    <div className="heading">
      <h2>{children}</h2>
      {action}
    </div>
  );
}
export function Link({
  children,
  on,
  cls = "",
}: {
  children: N;
  on: () => void;
  cls?: string;
}) {
  return (
    <button type="button" className={"link " + cls} onClick={on}>
      {children}
    </button>
  );
}
export function Primary({
  children,
  on,
  disabled = false,
  sticky = false,
}: {
  children: N;
  on?: () => void;
  disabled?: boolean;
  sticky?: boolean;
}) {
  const { pending } = useApp();
  const btn = (
    <button
      disabled={disabled || pending}
      type={on ? "button" : "submit"}
      className="primary"
      onClick={on}
    >
      {pending && <LoaderCircle className="spin" aria-hidden="true" />}
      {children}
    </button>
  );
  return sticky ? <div className="stickyAction">{btn}</div> : btn;
}
export function Field({
  label,
  v,
  set,
  type = "text",
  hint,
  error,
  required = false,
  placeholder = "",
  name,
  options,
  large = false,
  auto = false,
  readOnly = false,
  list,
}: {
  label: string;
  v: string;
  set: (s: string) => void;
  type?: string;
  hint?: N;
  error?: string;
  required?: boolean;
  placeholder?: string;
  name?: string;
  options?: Array<[string, string] | string>;
  large?: boolean;
  auto?: boolean;
  readOnly?: boolean;
  list?: string;
}) {
  const props = {
    name: name || label,
    value: v,
    required,
    "aria-invalid": !!error,
    onChange: (
      e: React.ChangeEvent<
        HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
      >,
    ) => set(e.target.value),
  };
  return (
    <label
      data-kind={options ? "select" : type}
      className={"field " + (large ? "large" : "")}
    >
      <span>{label}</span>
      {large && <span className="currency-unit">د.أ</span>}
      {options ? (
        <select {...props}>
          {options.map((x) => {
            const [key, s] = typeof x === "string" ? [x, x] : x;
            return (
              <option key={key} value={key}>
                {s}
              </option>
            );
          })}
        </select>
      ) : type === "area" ? (
        <textarea {...props} rows={3} placeholder={placeholder} />
      ) : (
        <input
          {...props}
          autoFocus={auto}
          list={list}
          readOnly={readOnly}
          placeholder={placeholder}
          dir={
            ["decimal", "date", "time", "tel"].includes(type) ? "ltr" : "auto"
          }
          type={type === "decimal" ? "text" : type}
          inputMode={type === "decimal" ? "decimal" : undefined}
        />
      )}
      {hint && <small>{hint}</small>}
      {error && (
        <small role="alert" className="red">
          {error}
        </small>
      )}
    </label>
  );
}
export function Toggle({
  v,
  set,
  children,
}: {
  v: boolean;
  set: (x: boolean) => void;
  children: N;
}) {
  return (
    <label className="toggle">
      <input
        type="checkbox"
        checked={v}
        onChange={(e) => set(e.target.checked)}
      />
      {children}
    </label>
  );
}
export function Tabs({
  items,
  v,
  set,
}: {
  items: string[];
  v: string;
  set: (s: string) => void;
}) {
  return (
    <div
      className="tabs"
      style={
        {
          "--pos": items.indexOf(v),
          "--total": items.length,
        } as React.CSSProperties
      }
    >
      <span aria-hidden="true" className="tab-glider" />
      {items.map((x) => (
        <button
          key={x}
          type="button"
          aria-pressed={v === x}
          onClick={() => set(x)}
        >
          {x}
        </button>
      ))}
    </div>
  );
}
export const options = (
  ls: { id: string; name: string }[],
  first = "اختر",
): [string, string][] => [
  ["", first],
  ...ls.map((x) => [x.id, x.name] as [string, string]),
];
export function Empty({
  children = "ما في سجلات",
  action,
}: {
  children?: N;
  action?: N;
}) {
  return (
    <div className="empty">
      <FolderOpen aria-hidden="true" />
      {children}
      {action && <div>{action}</div>}
    </div>
  );
}
export function Pager<T>({
  list,
  render,
  size = 30,
  empty,
}: {
  list: T[];
  render: (x: T, i: number) => N;
  size?: number;
  empty?: N;
}) {
  const [limit, set] = useFilter("limit", size);
  return list.length ? (
    <>
      {list.slice(0, limit).map(render)}
      {limit < list.length && (
        <Link on={() => set(limit + size)}>
          عرض المزيد · {list.length - limit}
        </Link>
      )}
    </>
  ) : (
    <Empty>{empty}</Empty>
  );
}
export const name = (b: Book, e: Entry) =>
  by(b.contacts, e.contact)?.name || e.notes || e.category || kinds[e.kind];
export const wh = (b: Book, w: string) =>
  by(b.warehouses, w)?.name || "كل المستودعات";
export function EntryRow({
  e,
  n,
  asDebt = false,
}: {
  e: Entry;
  n?: number;
  asDebt?: boolean;
}) {
  const { b, l, go, w } = useApp(),
    d = l.debts.get(e.id),
    origin = by(b.entries, e.parent || e.alloc[0]?.id),
    expense =
      origin?.kind === "expense" ? origin : e.kind === "expense" ? e : null;
  const note = expense
    ? "مصروف " + expense.category
    : e.kind === "in"
      ? origin && e.amount < origin.amount
        ? "قبض جزئي"
        : "قبض"
      : e.kind === "out"
        ? "دفعة لمورد"
        : kinds[e.kind];
  const id = e.kind === "in" && origin ? origin.ref : e.ref;
  const Icon = expense
    ? expense.category === "نقل"
      ? Truck
      : ReceiptText
    : e.kind === "transfer"
      ? ArrowLeftRight
      : e.kind === "in" || e.kind === "deposit"
        ? ArrowDownLeft
        : e.kind === "out" || e.kind === "withdraw"
          ? ArrowUpRight
          : e.kind === "buy"
            ? ShoppingBag
            : e.kind === "stock"
              ? PackageOpen
              : FileText;
  return (
    <Row
      cls={"transaction " + (expense ? "expense" : e.kind)}
      icon={<Icon />}
      title={expense?.notes || name(b, e)}
      note={
        <>
          {asDebt && d ? (
            <>
              <bdi>{id}</bdi> ·{" "}
              <span className={due(d) && due(d) < today() ? "red" : ""}>
                {state(d)} · {due(d) || "بلا موعد"}
              </span>
            </>
          ) : (
            <>
              {note}
              {(n == null || e.kind === "in") && (
                <>
                  {" "}
                  · <bdi dir="ltr">{id}</bdi>
                </>
              )}
              {d && <span> · {state(d)}</span>}
            </>
          )}
          {!w && " · " + wh(b, e.w)}
          {e.reversed ? " · معكوس" : e.draft ? " · مسودة" : ""}
        </>
      }
      end={
        <Money n={n ?? (asDebt && d ? d.left : e.amount)} signed={n != null} />
      }
      on={() =>
        go(asDebt && e.contact ? "contact" : "detail", {
          id: asDebt && e.contact ? e.contact : e.id,
          w: e.w,
        })
      }
    />
  );
}
export function AmountColumn({
  values,
  children,
}: {
  values: number[];
  children: N;
}) {
  const width = values.reduce(
    (max, n) => Math.max(max, format(n).length + (n > 0 ? 1 : 0)),
    0,
  );
  return (
    <div
      style={
        {
          "--column": Math.max(6.1, width * 0.565 + 1.28) + "em",
        } as React.CSSProperties
      }
    >
      {children}
    </div>
  );
}
export function useFilter<T>(key: string, initial: T) {
  const [s, set] = useState<T>(() =>
    typeof window === "undefined"
      ? initial
      : (history.state?.filters?.[key] ?? initial),
  );
  return [
    s,
    (next: T) => {
      set(next);
      history.replaceState(
        {
          ...history.state,
          filters: { ...history.state.filters, [key]: next },
        },
        "",
      );
    },
  ] as const;
}
export function Statement({
  entries,
  flows,
  asDebt,
  empty,
}: {
  entries?: Entry[];
  flows?: Report["flows"];
  asDebt?: boolean;
  empty?: N;
}) {
  const data: { e: Entry; amount?: number }[] = (
    flows ||
    entries?.map((e) => ({ e, amount: undefined })) ||
    []
  )
    .slice()
    .reverse();
  return (
    <AmountColumn values={data.map((x) => x.amount ?? x.e.amount)}>
      <Pager
        list={data}
        empty={empty}
        render={({ e, amount }, i) => (
          <React.Fragment key={e.id + i}>
            {data[i - 1]?.e.date !== e.date && (
              <h3>
                <bdi>{e.date}</bdi>
              </h3>
            )}
            <EntryRow e={e} n={amount} asDebt={asDebt} />
          </React.Fragment>
        )}
      />
    </AmountColumn>
  );
}
const directoryIcons: Record<string, LucideIcon> = {
  cash: Wallet,
  debts: Layers,
  buy: ShoppingBag,
  sale: Store,
  expense: ReceiptText,
  reports: ChartNoAxesCombined,
  warehouses: Warehouse,
  companies: Files,
  ask: MessagesSquare,
  admin: SlidersHorizontal,
  search: Search,
  contacts: UsersRound,
  documents: Files,
  capture: ScanLine,
  files: Paperclip,
  profile: Building2,
  opening: BookOpen,
  accountList: Landmark,
  settings: ListChecks,
  templates: FileText,
  tax: Percent,
  preferences: BellRing,
  review: FileClock,
  lock: LockKeyhole,
  audit: History,
  backup: DatabaseBackup,
};
export function Directory({
  items,
}: {
  items: [string, string, string?, string?][];
}) {
  const { go } = useApp();
  return (
    <div className="directory">
      {items.map(([title, page, id, note]) => {
        const Glyph = directoryIcons[id || page] || FileText;
        return (
          <Row
            key={title}
            title={title}
            icon={<Glyph />}
            note={note}
            arrow
            on={() => go(page, { id })}
          />
        );
      })}
    </div>
  );
}
export function Range({
  a,
  b,
  set,
}: {
  a: string;
  b: string;
  set: (a: string, b: string) => void;
}) {
  return (
    <div className="pair">
      <Field label="من" type="date" v={a} set={(s) => s && set(s, b)} />
      <Field label="إلى" type="date" v={b} set={(s) => s && set(a, s)} />
    </div>
  );
}
export function useBlob(id: string) {
  const { repo } = useApp(),
    [url, set] = useState("");
  useEffect(() => {
    let live = true,
      u = "";
    set("");
    if (id)
      repo
        .file(id)
        .then((blob) => {
          if (live) set((u = URL.createObjectURL(blob)));
        })
        .catch(() => {});
    return () => {
      live = false;
      URL.revokeObjectURL(u);
    };
  }, [id, repo]);
  return url;
}
export function useDraft<T>(init: () => T) {
  const { dirty } = useApp(),
    [s, set] = useState(init);
  return [
    s,
    (p: Partial<T>) => {
      dirty.current = true;
      set((x) => ({ ...x, ...p }));
    },
  ] as const;
}
export const openKind = (
  go: Context["go"],
  kind: Kind,
  w?: string,
  contact?: string,
  invoice?: string,
) => go("entry", { kind, w, contact, invoice });
export function validMessage(error: unknown) {
  return error instanceof Error && /^[\u0600-\u06ff]/.test(error.message)
    ? error.message
    : "تعذّر الحفظ. بياناتك لسه موجودة بالنموذج.";
}
