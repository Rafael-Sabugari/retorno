import type { Metadata } from "next";
import { rpcPorToken } from "@/lib/publico-server";
import { resolverPendenciaCliente } from "@/actions/publico";
import { BotaoEnviar } from "@/components/app/BotaoEnviar";
import { dataCurta, haQuantoTempo, MODELO_TRABALHO, RECOMENDACAO, STATUS_VAGA, type StatusVaga } from "@/lib/formato";
import { Parecer } from "./Parecer";

export const metadata: Metadata = { title: "Acompanhamento da vaga", robots: { index: false, follow: false }, referrer: "no-referrer" };

type Portal = {
  rotulo: string;
  vaga: { titulo: string; status: StatusVaga; localizacao: string; modelo: keyof typeof MODELO_TRABALHO; criterios: string[]; aberta_em: string; empresa: string; cliente: string | null };
  etapas: { id: string; nome: string; tipo: string; qtd: number }[];
  candidatos: { id: string; nome: string; cidade: string | null; etapa: string | null; status: string; desde: string; pareceres: { recomendacao: keyof typeof RECOMENDACAO; texto: string; autor: string; em: string }[] }[];
  pendencias: { id: string; motivo: string; proxima_acao: string; prazo: string | null; criado_em: string }[];
};

const Cartao = ({ children, titulo }: { children: React.ReactNode; titulo?: string }) => (
  <section className="rounded-cartao border border-linha bg-cartao p-5 sm:p-6">{titulo && <h2 className="mb-3 text-[16px] font-bold">{titulo}</h2>}{children}</section>
);

export default async function PortalCliente({ params }: PageProps<"/cliente/[token]">) {
  const { token } = await params;
  const { data: d } = await rpcPorToken<Portal>("portal_vaga", token);
  return (
    <div className="min-h-dvh bg-fundo">
      <header className="bg-lateral px-5 py-4 text-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-2">
          <span className="flex items-center gap-2 font-bold"><span className="grid h-7 w-7 place-items-center rounded-md bg-pri text-[13px]">R</span>Retorno</span>
          {d && <span className="text-[13px] text-white/70">{d.vaga.empresa}</span>}
        </div>
      </header>
      <main className="mx-auto grid max-w-4xl gap-4 px-5 py-8">
        {!d ? (
          <Cartao titulo="Link indisponível"><p className="text-[14px] text-suave">Este link expirou ou foi substituído. Peça um novo à equipe de recrutamento.</p></Cartao>
        ) : (
          <>
            <Cartao>
              <div className="text-[13px] text-suave">{d.vaga.cliente ?? d.vaga.empresa}{d.rotulo && ` · acesso de ${d.rotulo}`}</div>
              <h1 className="mt-1 text-[24px] font-bold tracking-[-0.01em]">{d.vaga.titulo}</h1>
              <p className="mt-1 text-[14px] text-suave">
                {STATUS_VAGA[d.vaga.status]?.nome} · {[MODELO_TRABALHO[d.vaga.modelo], d.vaga.localizacao].filter(Boolean).join(" · ")} · aberta em {dataCurta(d.vaga.aberta_em)}
              </p>
            </Cartao>

            {d.pendencias.length > 0 && (
              <Cartao titulo="Aguardando você">
                <ul className="grid gap-3">
                  {d.pendencias.map((p) => (
                    <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-atencao/30 bg-atencao-claro/50 p-3.5">
                      <div>
                        <div className="font-semibold">{p.motivo}</div>
                        {p.proxima_acao && <div className="text-[13px] text-suave">{p.proxima_acao}</div>}
                        <div className="text-[12px] text-suave">pedido {haQuantoTempo(p.criado_em)}{p.prazo && ` · até ${dataCurta(p.prazo)}`}</div>
                      </div>
                      <form action={resolverPendenciaCliente}>
                        <input type="hidden" name="token" value={token} />
                        <input type="hidden" name="id" value={p.id} />
                        <BotaoEnviar variante="secundario" pendente="Salvando…">Já resolvi</BotaoEnviar>
                      </form>
                    </li>
                  ))}
                </ul>
              </Cartao>
            )}

            <Cartao titulo="Andamento">
              <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {d.etapas.filter((e) => e.tipo !== "reprovado").map((e) => (
                  <li key={e.id} className="rounded-lg bg-claro px-3 py-2.5">
                    <div className="truncate text-[12px] font-semibold text-suave">{e.nome}</div>
                    <div className="text-[20px] font-bold">{e.qtd}</div>
                  </li>
                ))}
              </ol>
            </Cartao>

            <Cartao titulo="Candidatos em avaliação">
              {d.candidatos.length === 0 ? (
                <p className="text-[14px] text-suave">Ainda não há candidatos avançados nesta vaga. Eles aparecem aqui depois da triagem inicial.</p>
              ) : (
                <ul className="grid gap-3">
                  {d.candidatos.map((c) => (
                    <li key={c.id} className="grid gap-2 rounded-lg border border-linha p-4">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <span className="font-semibold">{c.nome}</span>
                        <span className="text-[12.5px] text-suave">{c.etapa}{c.cidade && ` · ${c.cidade}`} · desde {dataCurta(c.desde)}</span>
                      </div>
                      {c.pareceres.map((p, i) => (
                        <div key={i} className="rounded-md bg-claro px-3 py-2 text-[13px]">
                          <strong>{RECOMENDACAO[p.recomendacao]?.nome}</strong> · {p.autor} · {dataCurta(p.em)}
                          {p.texto && <p className="mt-1 whitespace-pre-line">{p.texto}</p>}
                        </div>
                      ))}
                      <Parecer token={token} candidatura={c.id} nome={c.nome} />
                    </li>
                  ))}
                </ul>
              )}
            </Cartao>
            <p className="text-center text-[12px] text-suave">Acesso restrito a esta vaga. Não encaminhe este link. Notas internas da equipe não aparecem aqui.</p>
          </>
        )}
      </main>
    </div>
  );
}
