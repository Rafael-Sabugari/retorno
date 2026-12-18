import { NextResponse, type NextRequest } from "next/server";
import { supabaseServidor } from "@/lib/supabase/server";
import { COOKIE_EMPRESA } from "@/lib/sessao";

export async function POST(request: NextRequest) {
  const supabase = await supabaseServidor();
  await supabase.auth.signOut();
  const destino = request.nextUrl.clone();
  destino.pathname = "/entrar";
  destino.search = "?aviso=saiu";
  const r = NextResponse.redirect(destino, { status: 303 });
  r.cookies.delete(COOKIE_EMPRESA);
  return r;
}
