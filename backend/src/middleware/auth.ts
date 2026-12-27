import type { RequestHandler } from "express";
import type { VerifyUser } from "../types/auth.js";
import { cookie } from "../controllers/auth.js";
import { authorize } from "../services/owner.js";
export function requireOwner(
  verify: VerifyUser,
  ownerId: string,
): RequestHandler {
  return async (req, res, next) => {
    const token = req.get("authorization")
      ? /^Bearer ([^\s,]+)$/i.exec(req.get("authorization") ?? "")?.[1]
      : cookie(req, "daftari_access");
    let status: number;
    try {
      status = token ? await authorize(token, verify, ownerId) : 401;
    } catch {
      status = 503;
    }
    if (status !== 200) {
      if (status === 401) res.set("WWW-Authenticate", "Bearer");
      res.status(status).json({
        error:
          status === 401
            ? "Unauthorized"
            : status === 403
              ? "Forbidden"
              : "Authentication unavailable",
      });
      return;
    }
    req.ownerId = ownerId;
    res.locals.token = token;
    next();
  };
}
