import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirPapel } from "@/lib/sessao";
import { Cartao, Etiqueta } from "@/components/ui";
import { BASE_LEGAL, dataCurta, ORIGEM, STATUS_CANDIDATURA, type StatusCandidatura } from "@/lib/formato";
import { FormDados } from "./FormDados";
import { LinkLinkedin } from "@/components/app/LinkedIn";
import { Anonimizar } from "./Anonimizar";

export const metadata: Metadata = { title: "Candidato" };

export default async function Candidato({ params }: PageProps<"/candidatos/[id]">) {
  const s = await exigirPapel("admin", "recrutador");
  const { id } = await params;
  const { data: c } = await s.supabase
    .from("candidatos")
    .select("id, nome, email, telefone, linkedin, cidade, origem, criado_em, anonimizado_em, candidaturas(id, status, criado_em, vagas(id, titulo), etapas_vaga(nome)), consentimentos(id, base_legal, concedido_em, revogado_em)")
    .eq("id", id).eq("empresa_id", s.atual.empresa_id).maybeSingle();
  if (!c) notFound();
  const cts = (c.candidaturas as unknown as { id: string; status: string; criado_em: string; vagas: { id: string; titulo: string } | null; etapas_vaga: { nome: string } | null }[]) ?? [];
  const consents = (c.consentimentos as unknown as { id: string; base_legal: keyof typeof BASE_LEGAL; concedido_em: string; revogado_em: string | null }[]) ?? [];

  return (
    <>
      <nav aria-label="Trilha" className="mb-3 text-[13px] text-suave"><Link href="/candidatos" className="hover:text-tinta">Candidatos</Link></nav>
      <div className="mb-6">
        <h1 className="flex items-center gap-2 text-[26px] font-bold tracking-[-0.02em]">{c.nome} <LinkLinkedin url={c.linkedin} nome={c.nome} /></h1>
        <p className="mt-1 text-[14px] text-suave">{ORIGEM[c.origem] ?? c.origem} · no banco desde {dataCurta(c.criado_em)}</p>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="grid content-start gap-4">
          <Cartao>
            <div className="border-b border-linha px-5 py-4"><h2 className="text-[16px] font-bold">Participações em vagas</h2></div>
            {cts.length === 0 ? <p className="px-5 py-4 text-[13.5px] text-suave">Não está em nenhuma vaga.</p> : (
              <ul className="divide-y divide-linha">
                {cts.map((ct) => {
                  const st = STATUS_CANDIDATURA[ct.status as StatusCandidatura];
                  return (
                    <li key={ct.id} className="relative flex flex-wrap items-center gap-3 px-5 py-3.5 hover:bg-claro/60">
                      <Link href={`/candidaturas/${ct.id}`} className="min-w-0 flex-1 font-semibold after:absolute after:inset-0 hover:text-pri">{ct.vagas?.titulo ?? "Vaga"}</Link>
                      <span className="text-[13px] text-suave">{ct.etapas_vaga?.nome}</span>
                      <Etiqueta tom={st.tom}>{st.nome}</Etiqueta>
                    </li>
                  );
                })}
              </ul>
            )}
          </Cartao>
          <Cartao className="p-5">
            <h2 className="mb-4 text-[16px] font-bold">Dados de contato</h2>
            <FormDados c={c} />
          </Cartao>
        </div>
        <Cartao className="self-start p-5">
          <h2 className="text-[15px] font-bold">Privacidade (LGPD)</h2>
          <p className="mt-0.5 text-[12.5px] text-suave">Base legal registrada para tratar os dados desta pessoa.</p>
          <ul className="mt-3 grid gap-2 text-[13.5px]">
            {consents.length === 0 && <li className="text-suave">Nenhum registro.</li>}
            {consents.map((x) => (
              <li key={x.id} className="rounded-lg bg-claro px-3 py-2">
                <div className="font-medium">{BASE_LEGAL[x.base_legal] ?? x.base_legal}</div>
                <div className="text-[12px] text-suave">Desde {dataCurta(x.concedido_em)}{x.revogado_em && ` · revogado em ${dataCurta(x.revogado_em)}`}</div>
              </li>
            ))}
          </ul>
          <div className="mt-4 grid gap-2 border-t border-linha pt-4">
            <h3 className="text-[13.5px] font-semibold">Direitos do titular</h3>
            <a href={`/candidatos/${c.id}/exportar`} className="inline-flex min-h-9 w-fit items-center rounded-lg border border-linha px-3 text-[13px] font-semibold hover:bg-claro">Exportar todos os dados (JSON)</a>
            {s.atual.papel === "admin" ? <Anonimizar id={c.id} nome={c.nome} /> : <p className="text-[12px] text-suave">Para anonimizar, peça a um administrador.</p>}
          </div>
        </Cartao>
      </div>
    </>
  );
}
