import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirPapel } from "@/lib/sessao";
import { CabecalhoPagina } from "@/components/ui";
import { Importador } from "./Importador";

export const metadata: Metadata = { title: "Importar candidatos" };

export default async function Importar({ params }: PageProps<"/vagas/[id]/importar">) {
  const s = await exigirPapel("admin", "recrutador");
  const { id } = await params;
  const { data: vaga } = await s.supabase.from("vagas").select("id, titulo").eq("id", id).eq("empresa_id", s.atual.empresa_id).maybeSingle();
  if (!vaga) notFound();
  return (
    <>
      <nav aria-label="Trilha" className="mb-3 text-[13px] text-suave"><Link href={`/vagas/${id}`} className="hover:text-tinta">{vaga.titulo}</Link></nav>
      <CabecalhoPagina titulo="Importar candidatos" descricao="Traga uma lista de uma planilha. Nada é gravado antes de você conferir a pré-visualização." />
      <div className="max-w-4xl"><Importador vagaId={id} vagaTitulo={vaga.titulo} /></div>
    </>
  );
}
