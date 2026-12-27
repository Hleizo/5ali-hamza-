import type { VerifyUser } from "../types/auth.js";
export async function authorize(
  token: string,
  verify: VerifyUser,
  ownerId: string,
) {
  const id = await verify(token);
  if (!id) return 401;
  return id === ownerId ? 200 : 403;
}
