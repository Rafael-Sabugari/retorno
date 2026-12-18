import type { Metadata } from "next";
import { sessao } from "@/lib/sessao";
import { EditorEtapas, type Etapa } from "./Editor";

export const metadata: Metadata = { title: "Etapas do processo" };

export default async function Etapas() {
  const s = await sessao();
  const { data } = await s.supabase.from("etapas_modelo").select("id, nome, tipo, prazo_retorno_dias").eq("empresa_id", s.atual.empresa_id).order("ordem");
  return <EditorEtapas inicial={(data ?? []) as Etapa[]} />;
}
