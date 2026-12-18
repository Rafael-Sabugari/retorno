import type { Metadata } from "next";
import Link from "next/link";
import { sessao } from "@/lib/sessao";
import { CabecalhoPagina, Cartao, Etiqueta } from "@/components/ui";
import { dataExtenso, prazoRelativo, situacaoEtapa } from "@/lib/formato";

export const metadata: Metadata = { title: "Retornos" };

type Linha = {
  candidatura_id: string; vaga_id: string; candidato_nome: string; vaga_titulo: string; etapa_nome: string | null; etapa_desde: string;
  prazo_retorno_dias: number | null; responsavel_id: string | null; compromisso_id: string | null; prometido_para: string | null; comunicado_em: string | null; status: string;
};

export default async function Retornos({ searchParams }: PageProps<"/retornos">) {
  const s = await sessao();
  const p = await searchParams;
  const minhas = p.minhas === "1";
  let q = s.supabase.from("retornos").select("*").eq("empresa_id", s.atual.empresa_id).order("prometido_para", { ascending: true, nullsFirst: false }).limit(500);
  if (minhas) q = q.eq("responsavel_id", s.user.id);
  const { data } = await q;
  const linhas = (data ?? []) as Linha[];

  const grupos: { chave: string; titulo: string; descricao: string; tom: "atraso" | "atencao" | "ok" | "neutro"; itens: Linha[] }[] = [
    { chave: "vencidos", titulo: "Prazo vencido", descricao: "Prometemos notícias e ainda não demos.", tom: "atraso", itens: [] },
    { chave: "hoje", titulo: "Vence hoje ou amanhã", descricao: "Dê o retorno ou remarque com motivo.", tom: "atencao", itens: [] },
    { chave: "semana", titulo: "Próximos dias", descricao: "Já combinados.", tom: "ok", itens: [] },
    { chave: "sem", titulo: "Sem prazo combinado", descricao: "Candidatos em processo que ainda não sabem quando terão notícias.", tom: "neutro", itens: [] },
  ];
  for (const l of linhas) {
    if (!l.prometido_para) { grupos[3].itens.push(l); continue; }
    const r = prazoRelativo(l.prometido_para);
    grupos[r.dias < 0 ? 0 : r.dias <= 1 ? 1 : 2].itens.push(l);
  }
  grupos[3].itens.sort((a, b) => a.etapa_desde.localeCompare(b.etapa_desde));
  const naoAvisados = linhas.filter((l) => l.prometido_para && !l.comunicado_em).length;

  return (
    <>
      <CabecalhoPagina
        titulo="Retornos"
        descricao="Cada candidato sabe quando terá notícias. Aqui fica o que foi prometido e o que está vencendo."
        acoes={s.atual.papel !== "gestor" && (
          <div className="flex rounded-lg border border-linha bg-cartao p-1 text-[13px] font-semibold">
            <Link href="/retornos" aria-current={!minhas ? "page" : undefined} className={`rounded-md px-3 py-1.5 ${!minhas ? "bg-pri-claro text-pri" : "text-suave"}`}>Todas as vagas</Link>
            <Link href="/retornos?minhas=1" aria-current={minhas ? "page" : undefined} className={`rounded-md px-3 py-1.5 ${minhas ? "bg-pri-claro text-pri" : "text-suave"}`}>Vagas que eu cuido</Link>
          </div>
        )}
      />
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {grupos.map((g) => (
          <a key={g.chave} href={`#${g.chave}`} className="rounded-cartao border border-linha bg-cartao p-4 hover:border-pri/40">
            <div className={`text-[26px] font-bold ${g.tom === "atraso" && g.itens.length ? "text-atraso" : g.tom === "atencao" && g.itens.length ? "text-atencao" : ""}`}>{g.itens.length}</div>
            <div className="text-[12.5px] font-semibold text-suave">{g.titulo}</div>
          </a>
        ))}
      </div>
      {naoAvisados > 0 && <p className="mb-4 text-[13px] text-atencao">{naoAvisados} prazo{naoAvisados === 1 ? "" : "s"} combinado{naoAvisados === 1 ? "" : "s"} ainda não {naoAvisados === 1 ? "foi informado" : "foram informados"} ao candidato.</p>}

      {linhas.length === 0 ? (
        <Cartao className="px-6 py-12 text-center">
          <h2 className="text-[17px] font-bold">Nada pendente</h2>
          <p className="mx-auto mt-1 max-w-md text-[13.5px] text-suave">Quando houver candidatos em vagas abertas, os retornos prometidos e os que faltam combinar aparecem aqui.</p>
        </Cartao>
      ) : (
        <div className="grid gap-4">
          {grupos.filter((g) => g.itens.length).map((g) => (
            <Cartao key={g.chave}>
              <div id={g.chave} className="scroll-mt-24 border-b border-linha px-5 py-4">
                <h2 className="text-[16px] font-bold">{g.titulo} <span className="text-suave">({g.itens.length})</span></h2>
                <p className="text-[12.5px] text-suave">{g.descricao}</p>
              </div>
              <ul className="divide-y divide-linha">
                {g.itens.map((l) => {
                  const rel = l.prometido_para ? prazoRelativo(l.prometido_para) : null;
                  const sit = l.prazo_retorno_dias ? situacaoEtapa(l.etapa_desde, l.prazo_retorno_dias) : null;
                  return (
                    <li key={l.candidatura_id} className="relative flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3.5 hover:bg-claro/60">
                      <div className="min-w-0 flex-1">
                        <Link href={`/candidaturas/${l.candidatura_id}`} className="font-semibold after:absolute after:inset-0 hover:text-pri">{l.candidato_nome}</Link>
                        <div className="truncate text-[12.5px] text-suave">{l.vaga_titulo}{l.etapa_nome && ` · ${l.etapa_nome}`}{l.status !== "ativa" && " · processo encerrado, falta o retorno final"}</div>
                      </div>
                      {rel && l.prometido_para ? (
                        <div className="flex flex-wrap items-center gap-2 text-[13px]">
                          <span className="capitalize">{dataExtenso(l.prometido_para)}</span>
                          <Etiqueta tom={rel.tom}>{rel.texto}</Etiqueta>
                          {!l.comunicado_em && <Etiqueta tom="atencao">não avisado</Etiqueta>}
                        </div>
                      ) : sit && (
                        <span className={`text-[13px] ${sit.atrasado ? "font-semibold text-atraso" : "text-suave"}`}>{sit.dias} dia{sit.dias === 1 ? "" : "s"} na etapa (prazo {l.prazo_retorno_dias})</span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </Cartao>
          ))}
        </div>
      )}
    </>
  );
}
