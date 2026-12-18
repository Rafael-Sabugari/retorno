import type { Metadata } from "next";
import Link from "next/link";
import { sessao } from "@/lib/sessao";
import { carregarPendencias } from "@/lib/pendencias";
import { CabecalhoPagina, Cartao } from "@/components/ui";
import { ItemPendencia } from "@/components/app/Pendencias";
import { AGUARDANDO, prazoRelativo, type Aguardando } from "@/lib/formato";

export const metadata: Metadata = { title: "Pendências" };

export default async function Pendencias({ searchParams }: PageProps<"/pendencias">) {
  const s = await sessao();
  const p = await searchParams;
  const equipe = s.atual.papel !== "gestor";
  const todas = await carregarPendencias();
  const minhas = p.ver !== "todas";
  // "Minhas": o que depende de mim (sou responsável, ou cuido da vaga e ninguém foi definido).
  const lista = equipe && minhas
    ? todas.filter((x) => x.responsavel_id === s.user.id || (!x.responsavel_id && x.vaga_resp === s.user.id) || (!x.responsavel_id && !x.vaga_resp))
    : todas;
  const ordem: Aguardando[] = equipe ? ["recrutadora", "gestor", "cliente", "candidato"] : ["gestor", "recrutadora", "cliente", "candidato"];
  const vencidas = lista.filter((x) => x.prazo && prazoRelativo(x.prazo).dias < 0).length;

  return (
    <>
      <CabecalhoPagina
        titulo="Pendências"
        descricao={equipe ? "O que está travando os processos, e de quem depende o próximo passo." : "O que aguarda você nas suas vagas."}
        acoes={equipe && (
          <div className="flex rounded-lg border border-linha bg-cartao p-1 text-[13px] font-semibold">
            <Link href="/pendencias" aria-current={minhas ? "page" : undefined} className={`rounded-md px-3 py-1.5 ${minhas ? "bg-pri-claro text-pri" : "text-suave"}`}>Comigo</Link>
            <Link href="/pendencias?ver=todas" aria-current={!minhas ? "page" : undefined} className={`rounded-md px-3 py-1.5 ${!minhas ? "bg-pri-claro text-pri" : "text-suave"}`}>Toda a equipe</Link>
          </div>
        )}
      />
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {ordem.map((a) => (
          <a key={a} href={`#${a}`} className="rounded-cartao border border-linha bg-cartao p-4 hover:border-pri/40">
            <div className="text-[26px] font-bold">{lista.filter((x) => x.aguardando === a).length}</div>
            <div className="text-[12.5px] font-semibold text-suave">{AGUARDANDO[a].nome}</div>
          </a>
        ))}
      </div>
      {vencidas > 0 && <p className="mb-4 text-[13px] font-semibold text-atraso">{vencidas} pendência{vencidas === 1 ? "" : "s"} com prazo vencido.</p>}
      {lista.length === 0 ? (
        <Cartao className="px-6 py-12 text-center">
          <h2 className="text-[17px] font-bold">Nenhuma pendência {equipe && minhas ? "com você" : "aberta"}</h2>
          <p className="mx-auto mt-1 max-w-md text-[13.5px] text-suave">Registre pendências dentro de uma vaga ou de um candidato quando algo depender de alguém — gestor, cliente ou o próprio candidato.</p>
        </Cartao>
      ) : (
        <div className="grid gap-4">
          {ordem.map((a) => {
            const itens = lista.filter((x) => x.aguardando === a);
            if (!itens.length) return null;
            return (
              <Cartao key={a}>
                <h2 id={a} className="scroll-mt-24 border-b border-linha px-5 py-4 text-[16px] font-bold">{AGUARDANDO[a].nome} <span className="text-suave">({itens.length})</span></h2>
                <ul className="divide-y divide-linha">
                  {itens.map((x) => <ItemPendencia key={x.id} p={x} podeResolver={equipe || x.aguardando === "gestor"} podeCancelar={equipe} />)}
                </ul>
              </Cartao>
            );
          })}
        </div>
      )}
    </>
  );
}
