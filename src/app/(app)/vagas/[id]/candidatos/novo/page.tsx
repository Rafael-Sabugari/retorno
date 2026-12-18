import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirPapel } from "@/lib/sessao";
import { CabecalhoPagina } from "@/components/ui";
import { FormNovo } from "./FormNovo";

export const metadata: Metadata = { title: "Adicionar candidato" };

export default async function NovoCandidato({ params }: PageProps<"/vagas/[id]/candidatos/novo">) {
  const s = await exigirPapel("admin", "recrutador");
  const { id } = await params;
  const [{ data: vaga }, { data: etapas }] = await Promise.all([
    s.supabase.from("vagas").select("id, titulo").eq("id", id).eq("empresa_id", s.atual.empresa_id).maybeSingle(),
    s.supabase.from("etapas_vaga").select("id, nome").eq("vaga_id", id).eq("tipo", "ativo").order("ordem"),
  ]);
  if (!vaga) notFound();
  return (
    <>
      <nav aria-label="Trilha" className="mb-3 text-[13px] text-suave"><Link href={`/vagas/${id}`} className="hover:text-tinta">{vaga.titulo}</Link></nav>
      <CabecalhoPagina titulo="Adicionar candidato" descricao={`Na vaga ${vaga.titulo}. Só o nome é obrigatório.`} />
      <div className="max-w-3xl"><FormNovo vagaId={id} etapas={etapas ?? []} /></div>
    </>
  );
}
