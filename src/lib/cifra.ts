import "server-only";
import { env } from "@/lib/env";

// Guarda o segredo dos links cifrado (AES-GCM). A chave vem do segredo do servidor; o banco nunca a vê.
async function chave() {
  const segredo = env.supabaseSecret();
  if (!segredo) throw new Error("Chave do servidor não configurada.");
  const bruto = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`retorno-links:${segredo}`));
  return crypto.subtle.importKey("raw", bruto, "AES-GCM", false, ["encrypt", "decrypt"]);
}

const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));
const deB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export async function cifrar(texto: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const c = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await chave(), new TextEncoder().encode(texto)));
  return `${b64(iv)}.${b64(c)}`;
}

export async function decifrar(valor: string) {
  const [iv, c] = valor.split(".");
  const p = await crypto.subtle.decrypt({ name: "AES-GCM", iv: deB64(iv) }, await chave(), deB64(c));
  return new TextDecoder().decode(p);
}
