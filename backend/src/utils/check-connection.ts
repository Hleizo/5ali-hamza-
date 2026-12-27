import { env } from "../config/env.js";
// Read public Auth configuration only. Do not sign in, inspect accounts or query tables.
try {
  const res = await fetch(env.SUPABASE_URL + "/auth/v1/settings", {
    headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY },
    redirect: "error",
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error();
  const data = (await res.json()) as { external?: object };
  if (!data.external) throw new Error();
  console.log("Supabase Auth reachable with the configured publishable key");
} catch {
  console.error("Supabase Auth connectivity check failed");
  process.exitCode = 1;
}
