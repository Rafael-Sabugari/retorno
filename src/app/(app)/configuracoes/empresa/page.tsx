import type { Metadata } from "next";
import { sessao } from "@/lib/sessao";
import { FormEmpresa } from "./Form";

export const metadata: Metadata = { title: "Empresa e privacidade" };

export default async function Empresa() {
  const s = await sessao();
  const { data } = await s.supabase.from("empresas").select("nome, retencao_meses, plano").eq("id", s.atual.empresa_id).single();
  return <FormEmpresa nome={data?.nome ?? ""} retencao={data?.retencao_meses ?? 24} />;
}
