import { supabase } from "../config/supabase.js";
import type { VerifyUser } from "../types/auth.js";
export const verifyUser: VerifyUser = async (token) => {
  const { data, error } = await supabase.auth.getUser(token);
  if (error) {
    if ([400, 401, 403, 422].includes(error.status ?? 0)) return null;
    throw new Error("Authentication unavailable");
  }
  return data.user?.id ?? null;
};
