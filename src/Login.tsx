import { useState } from "react";
import {
  ArrowLeft,
  Eye,
  EyeOff,
  LoaderCircle,
  LockKeyhole,
  PlayCircle,
} from "lucide-react";
import { Brand, Studio } from "./Studio";
import { api } from "./api";
import { validMessage } from "./ui";
export function Login({ ready }: { ready: () => void }) {
  const [pending, busy] = useState(false),
    [message, error] = useState(""),
    [visible, show] = useState(false);
  return (
    <main className="welcome auth-screen">
      <div className="welcome-top">
        <h1>
          <Brand />
        </h1>
        <button
          type="button"
          className="link try"
          onClick={() => location.assign("/?demo")}
        >
          <PlayCircle />
          جرّب بيانات تجريبية
        </button>
      </div>
      <Studio />
      <form
        className="onboard"
        onSubmit={async (e) => {
          e.preventDefault();
          if (pending) return;
          const data = new FormData(e.currentTarget);
          busy(true);
          error("");
          try {
            await api.json("/auth/login", {
              email: String(data.get("email")).trim(),
              password: data.get("password"),
            });
            ready();
          } catch (err) {
            error(validMessage(err));
          } finally {
            busy(false);
          }
        }}
      >
        <div className="onboard-title">
          <h2>تسجيل الدخول</h2>
          <p>أدخل بيانات حساب المالك لفتح دفتر منشأتك.</p>
        </div>
        <section>
          <label className="field">
            البريد الإلكتروني
            <input
              name="email"
              type="email"
              autoComplete="username"
              autoCapitalize="none"
              dir="ltr"
              required
            />
          </label>
          <label className="field">
            كلمة المرور
            <span className="auth-pass">
              <input
                dir="ltr"
                type={visible ? "text" : "password"}
                required
                name="password"
                autoComplete="current-password"
              />
              <button
                className="icon"
                type="button"
                aria-label={visible ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
                onClick={() => show(!visible)}
              >
                {visible ? <EyeOff /> : <Eye />}
              </button>
            </span>
          </label>
          {message && (
            <p className="red" role="alert">
              {message}
            </p>
          )}
        </section>
        <button className="primary" disabled={pending}>
          {pending ? <LoaderCircle className="spin" /> : <LockKeyhole />}دخول{" "}
          <ArrowLeft />
        </button>
      </form>
    </main>
  );
}
export function Logout() {
  const [message, set] = useState("");
  return (
    <>
      <button
        type="button"
        className="link red"
        onClick={() => {
          if (confirm("تسجيل الخروج من هذا الجهاز؟"))
            void api
              .logout()
              .catch(() =>
                set("تعذّر تسجيل الخروج. تحقّق من الاتصال وحاول مجدداً."),
              );
        }}
      >
        تسجيل الخروج
      </button>
      {message && <p role="alert">{message}</p>}
    </>
  );
}
