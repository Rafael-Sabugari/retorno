import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { PUBLICO } from "@/lib/publico";

const PUBLICAS = ["/entrar", "/cadastro", "/esqueci-senha", "/redefinir-senha", "/auth", "/acompanhar", "/cliente", "/vaga"];

// Cabeçalhos de segurança em todas as respostas (inclusive redirecionamentos).
const SEGURANCA: Record<string, string> = {
  "Content-Security-Policy": "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'",
  "X-Frame-Options": "DENY",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=()",
};
function proteger(r: NextResponse, caminho: string) {
  for (const [k, v] of Object.entries(SEGURANCA)) r.headers.set(k, v);
  // Links secretos: não vazam no Referer nem ficam em cache compartilhado.
  if (caminho.startsWith("/acompanhar/") || caminho.startsWith("/cliente/")) {
    r.headers.set("Referrer-Policy", "no-referrer");
    r.headers.set("Cache-Control", "private, no-store");
  }
  return r;
}

// Renova a sessão do Supabase a cada requisição e faz a checagem otimista de login.
// A autorização de verdade acontece no banco (RLS) e nas páginas do servidor.
export async function proxy(request: NextRequest) {
  let resposta = NextResponse.next({ request });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || PUBLICO.supabaseUrl;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || PUBLICO.supabaseKey;

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (lista) => {
        lista.forEach(({ name, value }) => request.cookies.set(name, value));
        resposta = NextResponse.next({ request });
        lista.forEach(({ name, value, options }) => resposta.cookies.set(name, value, options));
      },
    },
  });

  const { data } = await supabase.auth.getClaims();
  const logado = Boolean(data?.claims);
  const caminho = request.nextUrl.pathname;
  const publica = PUBLICAS.some((p) => caminho === p || caminho.startsWith(p + "/"));

  if (!logado && !publica) {
    const destino = request.nextUrl.clone();
    destino.pathname = "/entrar";
    destino.search = caminho !== "/" ? `?voltar=${encodeURIComponent(caminho)}` : "";
    return proteger(NextResponse.redirect(destino), caminho);
  }
  if (logado && (caminho === "/entrar" || caminho === "/cadastro")) {
    const destino = request.nextUrl.clone();
    destino.pathname = "/inicio";
    destino.search = "";
    return proteger(NextResponse.redirect(destino), caminho);
  }
  return proteger(resposta, caminho);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
