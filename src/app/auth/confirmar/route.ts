import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { supabaseServidor } from "@/lib/supabase/server";

// Recebe os links de e-mail do Supabase (confirmação, recuperação de senha, convite).
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const tokenHash = url.searchParams.get("token_hash");
  const tipo = url.searchParams.get("type") as EmailOtpType | null;
  const code = url.searchParams.get("code");
  const proximoBruto = url.searchParams.get("proximo") ?? "/inicio";
  const proximo = proximoBruto.startsWith("/") && !proximoBruto.startsWith("//") ? proximoBruto : "/inicio";
  const supabase = await supabaseServidor();

  let ok = false;
  if (tokenHash && tipo) ok = !(await supabase.auth.verifyOtp({ type: tipo, token_hash: tokenHash })).error;
  else if (code) ok = !(await supabase.auth.exchangeCodeForSession(code)).error;

  const destino = url.clone();
  destino.search = "";
  if (ok) {
    const [caminho, consulta] = proximo.split("?");
    destino.pathname = caminho;
    if (consulta) destino.search = "?" + consulta;
  } else {
    destino.pathname = "/entrar";
    destino.search = "?erro=link";
  }
  return NextResponse.redirect(destino);
}
