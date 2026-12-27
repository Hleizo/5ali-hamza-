import type { RequestHandler } from "express";
export const health: RequestHandler = (_req, res) => {
  res.json({ status: "ok" });
};
export const session: RequestHandler = (_req, res) => {
  res.json({ authenticated: true });
};
