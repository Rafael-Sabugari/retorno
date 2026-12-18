import "server-only";
import { supabasePublico } from "@/lib/supabase/server";
import { hashToken, tokenValido } from "@/lib/token";

/** Chama uma função pública do banco a partir do segredo do link. */
export async function rpcPorToken<T>(fn: string, token: string, extra: Record<string, unknown> = {}) {
  if (!tokenValido(token)) return { data: null as T | null, error: null };
  const { data, error } = await supabasePublico().rpc(fn, { p_hash: await hashToken(token), ...extra });
  return { data: (data ?? null) as T | null, error };
}
