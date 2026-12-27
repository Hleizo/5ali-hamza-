import { authentication } from "./controllers/auth.js";
import {cloudflare} from "./assistant/cloudflare.js"
import { business } from "./routes/business.js";
import { database } from "./repositories/database.js";
import { env } from "./config/env.js";
import { verifyUser } from "./repositories/auth.js";
import { createApp } from "./app.js";
import { demoAssistantRoutes } from "./routes/demo-assistant.js";
const provider=cloudflare(env)
const app = createApp({
  auth: authentication({
    ownerId: env.OWNER_USER_ID,
    origin: env.FRONTEND_URL,
    url: env.SUPABASE_URL,
    key: env.SUPABASE_PUBLISHABLE_KEY,
    production: env.NODE_ENV === "production",
  }),
  business: business(database,provider),
  demoAssistant: demoAssistantRoutes(provider),
  origin: env.FRONTEND_URL,
  ownerId: env.OWNER_USER_ID,
  production: env.NODE_ENV === "production",
  verify: verifyUser,
});
const server = app.listen(env.PORT, "0.0.0.0", () =>
  console.log("Daftari backend ready"),
);
server.on("error", () => {
  console.error("Backend failed to bind");
  process.exit(1);
});
server.requestTimeout = 30000;
server.headersTimeout = 15000;
for (const signal of ["SIGTERM", "SIGINT"])
  process.once(signal, () => {
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 10000).unref();
  });
