import type { Metadata } from "next";
import Link from "next/link";
import { exigirPapel } from "@/lib/sessao";
import { CabecalhoPagina, Cartao } from "@/components/ui";
import { haQuantoTempo } from "@/lib/formato";

export const metadata: Metadata = { title: "Mensagens" };

type Linha = {
  id: string; candidatura_id: string; texto: string; direcao: string; lida_em: string | null; criado_em: string;
  candidaturas: { candidatos: { nome: string } | null; vagas: { titulo: string } | null } | null;
};

export default async function Mensagens({ searchParams }: PageProps<"/mensagens">) {
  const s = await exigirPapel("admin", "recrutador");
  const p = await searchParams;
  const soNaoLidas = p.ver === "nao-lidas";
  const { data } = await s.supabase
    .from("mensagens")
    .select("id, candidatura_id, texto, direcao, lida_em, criado_em, candidaturas(candidatos(nome), vagas(titulo))")
    .eq("empresa_id", s.atual.empresa_id).eq("canal", "portal").eq("estado", "enviada")
    .order("criado_em", { ascending: false }).limit(500);

  // Uma linha por conversa: última mensagem e quantas respostas não lidas.
  const conversas = new Map<string, { ultima: Linha; naoLidas: number }>();
  for (const m of (data ?? []) as unknown as Linha[]) {
    const c = conversas.get(m.candidatura_id) ?? { ultima: m, naoLidas: 0 };
    if (m.direcao === "entrada" && !m.lida_em) c.naoLidas++;
    conversas.set(m.candidatura_id, c);
  }
  const lista = [...conversas.values()].filter((c) => !soNaoLidas || c.naoLidas > 0)
    .sort((a, b) => (b.naoLidas > 0 ? 1 : 0) - (a.naoLidas > 0 ? 1 : 0) || b.ultima.criado_em.localeCompare(a.ultima.criado_em));
  const totalNaoLidas = [...conversas.values()].reduce((n, c) => n + c.naoLidas, 0);

  return (
    <>
      <CabecalhoPagina
        titulo="Mensagens"
        descricao="Conversas privadas com candidatos pela página pessoal de cada um."
        acoes={
          <div className="flex rounded-lg border border-linha bg-cartao p-1 text-[13px] font-semibold">
            <Link href="/mensagens" aria-current={!soNaoLidas ? "page" : undefined} className={`rounded-md px-3 py-1.5 ${!soNaoLidas ? "bg-pri-claro text-pri" : "text-suave"}`}>Todas</Link>
            <Link href="/mensagens?ver=nao-lidas" aria-current={soNaoLidas ? "page" : undefined} className={`rounded-md px-3 py-1.5 ${soNaoLidas ? "bg-pri-claro text-pri" : "text-suave"}`}>Não lidas{totalNaoLidas > 0 && ` (${totalNaoLidas})`}</Link>
          </div>
        }
      />
      {lista.length === 0 ? (
        <Cartao className="px-6 py-12 text-center">
          <h2 className="text-[17px] font-bold">{soNaoLidas ? "Nenhuma mensagem nova" : "Nenhuma conversa ainda"}</h2>
          <p className="mx-auto mt-1 max-w-md text-[13.5px] text-suave">
            Abra um candidato, escreva em “Conversa” e use “Avisar pelo WhatsApp” para mandar o link pessoal. As respostas aparecem aqui.
          </p>
        </Cartao>
      ) : (
        <Cartao>
          <ul className="divide-y divide-linha">
            {lista.map(({ ultima: m, naoLidas }) => {
              const nome = m.candidaturas?.candidatos?.nome ?? "Candidato";
              return (
                <li key={m.candidatura_id} className={`relative flex items-start gap-3 px-5 py-3.5 hover:bg-claro/60 ${naoLidas ? "bg-pri-claro/40" : ""}`}>
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-pri-claro text-[13px] font-bold text-pri">{nome.split(/\s+/).map((x) => x[0]).slice(0, 2).join("").toUpperCase()}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <Link href={`/candidaturas/${m.candidatura_id}#conversa`} className={`truncate after:absolute after:inset-0 hover:text-pri ${naoLidas ? "font-bold" : "font-semibold"}`}>{nome}</Link>
                      <span className="shrink-0 text-[12px] text-suave">{haQuantoTempo(m.criado_em)}</span>
                    </div>
                    <div className="truncate text-[12.5px] text-suave">{m.candidaturas?.vagas?.titulo}</div>
                    <div className={`mt-0.5 truncate text-[13.5px] ${naoLidas ? "font-semibold text-tinta" : "text-suave"}`}>{m.direcao === "saida" ? "Você: " : ""}{m.texto}</div>
                  </div>
                  {naoLidas > 0 && <span className="mt-1 rounded-full bg-pri px-2 py-0.5 text-[12px] font-bold text-white" aria-label={`${naoLidas} não lidas`}>{naoLidas}</span>}
                </li>
              );
            })}
          </ul>
        </Cartao>
      )}
    </>
  );
}
