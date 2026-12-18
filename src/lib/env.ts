import { PUBLICO } from "./publico";

function obrigatoria(nome: string, valor: string | undefined) {
  if (!valor) throw new Error(`Variável de ambiente ausente: ${nome}. Veja .env.example.`);
  return valor;
}

export const env = {
  supabaseUrl: () => obrigatoria("NEXT_PUBLIC_SUPABASE_URL", process.env.NEXT_PUBLIC_SUPABASE_URL || PUBLICO.supabaseUrl),
  supabaseKey: () => obrigatoria("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || PUBLICO.supabaseKey),
  supabaseSecret: () => obrigatoria("SUPABASE_SECRET_KEY", process.env.SUPABASE_SECRET_KEY),
  siteUrl: () => process.env.NEXT_PUBLIC_SITE_URL || (process.env.NODE_ENV === "production" ? PUBLICO.siteUrl : "http://localhost:3000"),
};
