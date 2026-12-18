import type { Metadata } from "next";
import Link from "next/link";
import { exigirPapel } from "@/lib/sessao";
import { Aviso, CabecalhoPagina, Cartao, Etiqueta } from "@/components/ui";
import { LinkLinkedin } from "@/components/app/LinkedIn";
import { ORIGEM, STATUS_CANDIDATURA, type StatusCandidatura } from "@/lib/formato";

export const metadata: Metadata = { title: "Candidatos" };

export default async function Candidatos({ searchParams }: PageProps<"/candidatos">) {
  const s = await exigirPapel("admin", "recrutador");
  const p = await searchParams;
  const busca = typeof p.q === "string" ? p.q.trim().slice(0, 80).replace(/[%_,()]/g, "") : "";
  let q = s.supabase
    .from("candidatos")
    .select("id, nome, email, cidade, origem, linkedin, criado_em, candidaturas(id, status, vagas(titulo))")
    .eq("empresa_id", s.atual.empresa_id)
    .is("anonimizado_em", null)
    .order("criado_em", { ascending: false })
    .limit(100);
  if (busca) q = q.or(`nome.ilike.%${busca}%,email.ilike.%${busca}%`);
  const { data } = await q;
  const lista = data ?? [];

  return (
    <>
      <CabecalhoPagina titulo="Candidatos" descricao="Banco de talentos da empresa: todas as pessoas que já passaram por alguma vaga." />
      {p.anonimizado && <div className="mb-4"><Aviso tom="ok">Dados anonimizados. O pedido ficou registrado.</Aviso></div>}
      <form action="/candidatos" className="mb-4 flex flex-wrap gap-2">
        <input name="q" defaultValue={busca} placeholder="Buscar por nome ou e-mail" aria-label="Buscar candidatos"
          className="min-h-10 min-w-0 flex-1 rounded-lg border border-linha bg-cartao px-3 text-[14px] focus:border-pri focus:outline-none sm:max-w-sm" />
        <button className="min-h-10 rounded-lg border border-linha bg-cartao px-3 text-[13.5px] font-semibold hover:bg-claro">Buscar</button>
        {busca && <Link href="/candidatos" className="inline-flex min-h-10 items-center px-2 text-[13px] font-semibold text-pri underline underline-offset-4">Limpar</Link>}
      </form>
      {lista.length === 0 ? (
        <Cartao className="px-6 py-12 text-center">
          <h2 className="text-[17px] font-bold">{busca ? "Ninguém encontrado" : "Nenhum candidato ainda"}</h2>
          <p className="mx-auto mt-1 max-w-md text-[13.5px] text-suave">{busca ? "Tente outro nome ou e-mail." : "Candidatos são adicionados dentro de cada vaga — um a um ou importando uma planilha."}</p>
          {!busca && <Link href="/vagas" className="mt-4 inline-flex min-h-10 items-center rounded-lg bg-pri px-4 text-[13.5px] font-semibold text-white">Ir para as vagas</Link>}
        </Cartao>
      ) : (
        <Cartao>
          <ul className="divide-y divide-linha">
            {lista.map((c) => {
              const cts = (c.candidaturas as unknown as { id: string; status: string; vagas: { titulo: string } | null }[]) ?? [];
              return (
                <li key={c.id} className="relative flex flex-wrap items-center gap-3 px-6 py-3.5 hover:bg-claro/60">
                  <div className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <Link href={`/candidatos/${c.id}`} className="font-semibold after:absolute after:inset-0 hover:text-pri">{c.nome}</Link>
                      <LinkLinkedin url={c.linkedin} nome={c.nome} />
                    </span>
                    <div className="truncate text-[12.5px] text-suave">{[c.email, c.cidade, ORIGEM[c.origem]].filter(Boolean).join(" · ")}</div>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {cts.slice(0, 3).map((ct) => (
                      <Etiqueta key={ct.id} tom={ct.status === "ativa" ? "pri" : STATUS_CANDIDATURA[ct.status as StatusCandidatura]?.tom}>{ct.vagas?.titulo ?? "Vaga"}</Etiqueta>
                    ))}
                    {cts.length > 3 && <Etiqueta>+{cts.length - 3}</Etiqueta>}
                  </div>
                </li>
              );
            })}
          </ul>
          {lista.length === 100 && <p className="border-t border-linha px-6 py-3 text-[12.5px] text-suave">Mostrando os 100 mais recentes. Use a busca para encontrar outras pessoas.</p>}
        </Cartao>
      )}
    </>
  );
}
