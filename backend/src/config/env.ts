import { config } from "dotenv";
import { fileURLToPath } from "node:url";
import { z } from "zod";

config({
  path: fileURLToPath(new URL("../../.env", import.meta.url)),
  override: false,
  quiet: true,
});
const settings = z
  .object({
    PORT: z.coerce.number().int().min(1).max(65535),
    NODE_ENV: z.enum(["development", "test", "production"]),
    FRONTEND_URL: z
      .url({ protocol: /^https?$/ })
      .transform((value) => new URL(value).origin),
    SUPABASE_URL: z
      .url({ protocol: /^https$/ })
      .refine((s) => /^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(s))
      .transform((s) => new URL(s).origin),
    SUPABASE_PUBLISHABLE_KEY: z
      .string()
      .trim()
      .regex(/^sb_publishable_[a-zA-Z0-9_-]+$/),
    CLOUDFLARE_ACCOUNT_ID:z.string().trim().default(""),
    CLOUDFLARE_API_TOKEN:z.string().trim().default(""),
    AI_MODEL:z.literal("@cf/openai/gpt-oss-120b").default("@cf/openai/gpt-oss-120b"),
    AI_MAX_TOKENS:z.coerce.number().int().min(256).max(2048).default(1024),
    OWNER_USER_ID: z.uuid(),
  })
  .safeParse(process.env);
if (!settings.success) {
  console.error(
    "Check backend environment fields",
    settings.error.issues.map((issue) => issue.path.join(".")),
  );
  process.exit(1);
}
export const env = Object.freeze(settings.data);
