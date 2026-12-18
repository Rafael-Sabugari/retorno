import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { supabaseServidor } from "@/lib/supabase/server";

export type Papel = "admin" | "recrutador" | "gestor";
export type Vinculo = { empresa_id: string; papel: Papel; empresa_nome: string };

export const COOKIE_EMPRESA = "retorno_empresa";

export const PAPEIS: Record<Papel, { nome: string; descricao: string }> = {
  admin: { nome: "Admin", descricao: "Acesso total: empresa, usuários, processo, dados e plano." },
  recrutador: { nome: "Recrutadora", descricao: "Gerencia vagas e candidatos, registra feedbacks e cria tarefas." },
  gestor: { nome: "Gestor", descricao: "Acompanha as vagas em que é gestor e registra feedbacks." },
};

/** Usuário logado (validado no servidor do Supabase). */
export const usuarioAtual = cache(async () => {
  const supabase = await supabaseServidor();
  const { data } = await supabase.auth.getUser();
  return data.user;
});

/** Usuário + empresas a que pertence + empresa selecionada. Redireciona se faltar algo. */
export const sessao = cache(async () => {
  const user = await usuarioAtual();
  if (!user) redirect("/entrar");
  const supabase = await supabaseServidor();
  const [{ data: membros }, { data: perfil }] = await Promise.all([
    supabase.from("membros").select("empresa_id, papel, empresas(nome)").eq("usuario_id", user.id),
    supabase.from("perfis").select("nome, email").eq("id", user.id).maybeSingle(),
  ]);
  const vinculos: Vinculo[] = (membros ?? []).map((m) => ({
    empresa_id: m.empresa_id,
    papel: m.papel as Papel,
    empresa_nome: (m.empresas as unknown as { nome: string } | null)?.nome ?? "Empresa",
  }));
  if (!vinculos.length) redirect("/primeiro-acesso");
  const escolhida = (await cookies()).get(COOKIE_EMPRESA)?.value;
  const atual = vinculos.find((v) => v.empresa_id === escolhida) ?? vinculos[0];
  const nome = perfil?.nome || (user.user_metadata?.nome as string) || user.email?.split("@")[0] || "Você";
  return { user, nome, email: user.email ?? "", vinculos, atual, supabase };
});

export async function exigirPapel(...papeis: Papel[]) {
  const s = await sessao();
  if (!papeis.includes(s.atual.papel)) redirect("/inicio?sem_permissao=1");
  return s;
}

export function iniciais(nome: string) {
  return nome.trim().split(/\s+/).map((p) => p[0]).slice(0, 2).join("").toUpperCase() || "?";
}
