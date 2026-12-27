const base = (
  process.env.NEXT_PUBLIC_API_URL ||
  (process.env.NODE_ENV === "development" ? "http://localhost:5000" : "")
).replace(/\/$/, "");
let refreshing: Promise<Response> | undefined;
export class AccessError extends Error {}
const sessions =
  typeof window === "undefined" || !("BroadcastChannel" in window)
    ? undefined
    : new BroadcastChannel("daftari-session");
const signedOut = () => window.dispatchEvent(new Event("daftari-logout"));
if (sessions) sessions.onmessage = signedOut;
async function call(path: string, init: RequestInit) {
  try {
    return await fetch(base + path, {
      ...init,
      credentials: "include",
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(path.includes("files/") ? 90000 : 60000),
    });
  } catch {
    throw Error("تعذّر الاتصال بالخادم. تحقّق من الإنترنت ثم أعد المحاولة.");
  }
}
async function request(path: string, init: RequestInit = {}) {
  let res = await call(path, init);
  if (res.status === 401 && path.startsWith("/api/")) {
    refreshing ??= call("/auth/refresh", { method: "POST" }).finally(() => {
      refreshing = undefined;
    });
    const session = await refreshing;
    res = session.ok ? await call(path, init) : session;
  }
  if (res.status === 401 || res.status === 403) {
    if (path.startsWith("/api/")) signedOut();
    throw new AccessError(
      path === "/auth/login"
        ? "تحقق من البريد وكلمة المرور وصلاحية حساب المالك."
        : "سجّل الدخول للمتابعة.",
    );
  }
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw Error(
      res.status === 429
        ? "طلبات كثيرة. حاول بعد دقيقة."
        : res.status === 413
          ? "حجم الملف أو الطلب كبير جداً."
          : data?.error || "تعذّر إتمام الطلب. حاول مرة ثانية.",
    );
  }
  return res;
}
export const api = {
  async json<T>(path: string, body?: unknown): Promise<T> {
    const r = await request(
      path,
      body
        ? {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          }
        : {},
    );
    return r.status === 204 ? (undefined as T) : r.json();
  },
  async logout() {
    await request("/auth/logout", { method: "POST" });
    sessions?.postMessage("logout");
    signedOut();
  },
  async upload(hash: string, file: Blob) {
    await request("/api/files/" + hash, {
      method: "PUT",
      body: file,
      headers: { "Content-Type": file.type },
    });
  },
  async download(hash: string) {
    return (await request("/api/files/" + hash)).blob();
  },
};
