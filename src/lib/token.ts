// Segredos dos links externos. O banco guarda só o hash; o link completo aparece uma vez.

export function gerarToken() {
  const b = new Uint8Array(32);
  crypto.getRandomValues(b);
  return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function hashToken(token: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

export const tokenValido = (t: string) => /^[A-Za-z0-9_-]{40,60}$/.test(t);
