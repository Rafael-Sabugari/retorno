import "server-only";
import { cache } from "react";
import { sessao } from "@/lib/sessao";

/** Pessoas da empresa atual (para escolher responsável e gestor). */
export const pessoasDaEmpresa = cache(async () => {
  const s = await sessao();
  const { data: membros } = await s.supabase.from("membros").select("usuario_id, papel").eq("empresa_id", s.atual.empresa_id);
  const ids = (membros ?? []).map((m) => m.usuario_id);
  const { data: perfis } = ids.length ? await s.supabase.from("perfis").select("id, nome, email").in("id", ids) : { data: [] };
  const nomes = new Map((perfis ?? []).map((p) => [p.id, p.nome || p.email.split("@")[0]]));
  return (membros ?? [])
    .map((m) => ({ id: m.usuario_id as string, papel: m.papel as string, nome: nomes.get(m.usuario_id) ?? "Usuário" }))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
});

export const empresaAtual = cache(async () => {
  const s = await sessao();
  const { data } = await s.supabase.from("empresas").select("nome, plano, modo_consultoria, retencao_meses").eq("id", s.atual.empresa_id).single();
  return data ?? { nome: s.atual.empresa_nome, plano: "gratuito", modo_consultoria: true, retencao_meses: 24 };
});

export const clientesAtivos = cache(async () => {
  const s = await sessao();
  const { data } = await s.supabase.from("clientes").select("id, nome").eq("empresa_id", s.atual.empresa_id).eq("ativo", true).order("nome");
  return data ?? [];
});
