import type { Metadata } from "next";
import { sessao } from "@/lib/sessao";
import { EditorEtapas, type Etapa } from "@/components/app/EditorEtapas";
import { salvarEtapas } from "@/actions/config";

export const metadata: Metadata = { title: "Etapas do processo" };

export default async function Etapas() {
  const s = await sessao();
  const { data } = await s.supabase.from("etapas_modelo").select("id, nome, tipo, prazo_retorno_dias").eq("empresa_id", s.atual.empresa_id).order("ordem");
  return <EditorEtapas inicial={(data ?? []) as Etapa[]} salvar={salvarEtapas} descricao="Cada etapa tem um prazo de retorno: o máximo de dias que um candidato fica sem notícias nela. Mudanças valem para as próximas vagas criadas." />;
}
