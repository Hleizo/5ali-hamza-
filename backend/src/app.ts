import express, { type ErrorRequestHandler } from "express";
import helmet from "helmet";
import cors from "cors";
import { rateLimit } from "express-rate-limit";
import { routes } from "./routes/index.js";
import { requireOwner } from "./middleware/auth.js";
import type { VerifyUser } from "./types/auth.js";

export function createApp(options: {
  origin: string;
  ownerId: string;
  verify: VerifyUser;
  production: boolean;
  auth?: express.Router;
  business?: express.Router;
  demoAssistant?: express.Router;
}) {
  const app = express();
  app.disable("x-powered-by");
  if (options.production) app.set("trust proxy", 1);
  app.use(helmet());
  app.use((req, res, next) => {
    res.set("Cache-Control", "no-store");
    const origin = req.get("origin");
    if (origin && origin !== options.origin) {
      res.status(403).json({ error: "Origin denied" });
      return;
    }
    next();
  });
  app.use(
    cors({
      origin: options.origin,
      allowedHeaders: ["Authorization", "Content-Type"],
      methods: ["GET", "HEAD", "OPTIONS", "POST", "PUT", "PATCH"],
      credentials: true,
    }),
  );
  app.use(
    rateLimit({
      windowMs: 60000,
      limit: 300,
      standardHeaders: "draft-8",
      legacyHeaders: false,
      skip: (req) => req.path === "/health",
      message: { error: "Too many requests" },
    }),
  );
  app.use("/auth", express.json({ limit: "8kb" }));
  if (options.auth) app.use("/auth", options.auth);
  app.use("/api", (req, res, next) => {
    if (
      req.headers.cookie &&
      !["GET", "HEAD"].includes(req.method) &&
      req.get("origin") !== options.origin
    ) {
      res.sendStatus(403);
      return;
    }
    next();
  });
  if (options.demoAssistant)
    app.use(
      "/api/assistant/demo",
      express.json({ limit: "8kb" }),
      options.demoAssistant,
    );
  app.use(routes(requireOwner(options.verify, options.ownerId)));
  if (options.business)
    app.use("/api", express.json({ limit: "16mb" }), options.business);
  app.use((_req, res) => {
    res.status(404).json({ error: "Not found" });
  });
  const fail: ErrorRequestHandler = (_error, _req, res, _next) => {
    if ((_error.status === 413 || _error.status === 400) && !res.headersSent) {
      res.sendStatus(_error.status);
      return;
    }
    if (!res.headersSent) res.status(500).json({ error: "Unexpected error" });
  };
  app.use(fail);
  return app;
}
