/** Aceita só caminhos internos (evita redirecionamento para outro site, inclusive com "/\\" e "//"). */
export function caminhoInterno(v: unknown, padrao = "/inicio") {
  const s = typeof v === "string" ? v.trim() : "";
  if (!s.startsWith("/") || s.startsWith("//") || /[\\\u0000-\u001f]/.test(s)) return padrao;
  try {
    const u = new URL(s, "https://retorno.local");
    return u.origin === "https://retorno.local" ? u.pathname + u.search + u.hash : padrao;
  } catch {
    return padrao;
  }
}
