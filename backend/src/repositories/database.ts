import { createClient } from "@supabase/supabase-js";
import { env } from "../config/env.js";
import { Problem, type Database } from "../types/database.js";
export function database(token: string, owner: string): Database {
  const client = createClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, {
    accessToken: async () => token,
    global: {
      fetch: (input, init) =>
        fetch(input, {
          ...init,
          redirect: "error",
          signal: AbortSignal.timeout(45000),
        }),
    },
  });
  const storage = client.storage.from("daftari-private");
  const path = (hash: string) => owner + "/" + hash;
  async function rpc(name: string, args: Record<string, unknown>) {
    const { data, error } = await client.rpc(name, args);
    if (error) {
      if (error.code === "42501") throw new Problem(403);
      if (
        error.code === "23505" ||
        /Stale revision|Conflicting request/.test(error.message)
      )
        throw new Problem(
          409,
          "تغيّرت البيانات أو تكرر السجل. راجع الدفتر وحدّث البيانات.",
        );
      if (error.code === "P0001" || /^(22|23)/.test(error.code))
        throw new Problem(
          422,
          /Reconciliation/.test(error.message)
            ? "فشلت مطابقة الأرصدة. لم يُعتمد التغيير."
            : /later|dependent/.test(error.message)
              ? "اعكس الحركات اللاحقة المرتبطة أولاً"
              : "راجع المبالغ والتواريخ والحسابات المرتبطة. لم يُعتمد التغيير.",
        );
      throw new Problem(503);
    }
    return data;
  }
  return {
    chat:(op,payload)=>rpc("assistant_history",{op,payload}),
    read: (rev) => rpc("read_book", { known_revision: rev }),
    commit: (expected, operation, changes) =>
      rpc("commit_book", { expected, operation, changes }),
    async upload(hash, bytes, type) {
      const { error } = await storage.upload(path(hash), bytes, {
        contentType: type,
        upsert: false,
        cacheControl: "0",
      });
      if (error && !/duplicate|already exists/i.test(error.message))
        throw new Problem(503);
    },
    async size(hash, type) {
      const { data, error } = await storage.info(path(hash));
      if (
        error ||
        !data ||
        (data.contentType ?? data.metadata?.mimetype)?.split(";")[0] !== type
      )
        throw new Problem(422, "تعذّر التحقق من المرفق");
      return Number(data.size ?? data.metadata?.size);
    },
    async download(hash) {
      const { data, error } = await storage.download(path(hash));
      if (error || !data) throw new Problem(404);
      return data;
    },
  };
}
