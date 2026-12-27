import { Router, type RequestHandler } from "express";
import { health, session } from "../controllers/system.js";
export function routes(owner: RequestHandler) {
  const router = Router();
  router.get("/health", health);
  router.use("/api", owner);
  router.get("/api/session", session);
  return router;
}
