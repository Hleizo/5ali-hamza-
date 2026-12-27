import { Router, type Request, type Response } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
export const cookie = (req: Request, key: string) =>
  req.headers.cookie
    ?.split(";")
    .map((v) => v.trim())
    .find((v) => v.startsWith(key + "="))
    ?.slice(key.length + 1) || "";
const credentials = z
  .object({ email: z.email().max(320), password: z.string().min(1).max(1024) })
  .strict();
const session = z.object({
  user: z.object({ id: z.uuid() }),
  access_token: z.string().min(1),
  refresh_token: z.string().min(1),
  expires_in: z.number().positive(),
});
export function authentication(
  config: {
    ownerId: string;
    origin: string;
    production: boolean;
    url: string;
    key: string;
  },
  request = fetch,
) {
  const router = Router(),
    options = {
      httpOnly: true,
      secure: config.production,
      sameSite: config.production ? ("none" as const) : ("lax" as const),
      path: "/",
    };
  const clear = (res: Response) => {
    for (const name of ["daftari_access", "daftari_refresh"])
      res.clearCookie(name, options);
  };
  const call = (path: string, body: unknown, token?: string) =>
    request(config.url + "/auth/v1/" + path, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: config.key,
        ...(token ? { Authorization: "Bearer " + token } : {}),
      },
      body: JSON.stringify(body),
      redirect: "error",
      signal: AbortSignal.timeout(12000),
    });
  // Presence is only a startup hint. Protected requests still verify the token.
  router.get("/status", (req, res) => {
    res.json({
      hasSession: Boolean(
        cookie(req, "daftari_access") || cookie(req, "daftari_refresh"),
      ),
    });
  });
  router.use((req, res, next) => {
    if (req.get("origin") !== config.origin) {
      res.sendStatus(403);
      return;
    }
    next();
  });
  router.post("/logout", async (req, res) => {
    let token = cookie(req, "daftari_access");
    const refresh_token = cookie(req, "daftari_refresh");
    try {
      if (!token && refresh_token) {
        const refreshed = await call("token?grant_type=refresh_token", {
          refresh_token,
        });
        if (refreshed.ok)
          token = session.parse(await refreshed.json()).access_token;
        else if (refreshed.status >= 500 || refreshed.status === 429) {
          res.sendStatus(503);
          return;
        }
      }
      if (token) {
        const r = await call("logout?scope=local", {}, token);
        if (!r.ok && r.status !== 401) {
          res.sendStatus(503);
          return;
        }
      }
      clear(res);
      res.sendStatus(204);
    } catch {
      res.sendStatus(503);
    }
  });
  router.post(
    ["/login", "/refresh"],
    rateLimit({ limit: 20, windowMs: 60000, legacyHeaders: false }),
    async (req, res) => {
      const login = req.path === "/login";
      const parsed = credentials.safeParse(req.body),
        refresh_token = cookie(req, "daftari_refresh");
      if (login && !parsed.success) {
        res.sendStatus(400);
        return;
      }
      if (!login && !refresh_token) {
        res.sendStatus(401);
        return;
      }
      try {
        const response = await call(
          "token?grant_type=" + (login ? "password" : "refresh_token"),
          login ? parsed.data : { refresh_token },
        );
        if (!response.ok) {
          res.sendStatus(
            response.status === 429 ? 429 : response.status >= 500 ? 503 : 401,
          );
          return;
        }
        const data = session.parse(await response.json());
        if (data.user.id !== config.ownerId) {
          clear(res);
          await call("logout?scope=local", {}, data.access_token).catch(
            () => {},
          );
          res.sendStatus(403);
          return;
        }
        res.cookie("daftari_access", data.access_token, {
          ...options,
          maxAge: data.expires_in * 1000,
        });
        res.cookie("daftari_refresh", data.refresh_token, {
          ...options,
          maxAge: 30 * 86400000,
        });
        res.json({ authenticated: true });
      } catch {
        res.sendStatus(503);
      }
    },
  );
  return router;
}
