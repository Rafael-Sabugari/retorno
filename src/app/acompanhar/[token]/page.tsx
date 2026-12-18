import type { Metadata } from "next";
import { rpcPorToken } from "@/lib/publico-server";
import { dataHora, dataLonga } from "@/lib/formato";
import { Responder } from "./Responder";

export const metadata: Metadata = { title: "Acompanhe seu processo", robots: { index: false, follow: false }, referrer: "no-referrer" };

type Dados = {
  primeiro_nome: string; vaga: string; empresa: string; cliente: string | null; status: "ativa" | "contratada" | "reprovada" | "desistiu";
  vaga_encerrada: boolean; etapas: { nome: string; atual: boolean }[]; proximo_retorno: string | null;
  pode_responder: boolean;
  mensagens: { texto: string; em: string; canal: string; minha: boolean; autor: string | null }[];
};

function Moldura({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-fundo">
      <header className="bg-lateral px-5 py-4 text-white">
        <div className="mx-auto flex max-w-2xl items-center gap-2 font-bold"><span className="grid h-7 w-7 place-items-center rounded-md bg-pri text-[13px]">R</span>Retorno</div>
      </header>
      <main className="mx-auto grid max-w-2xl gap-4 px-5 py-8">{children}</main>
    </div>
  );
}

export default async function Acompanhar({ params }: PageProps<"/acompanhar/[token]">) {
  const { token } = await params;
  const { data: d } = await rpcPorToken<Dados>("acompanhamento_candidato", token);
  if (!d)
    return (
      <Moldura>
        <section className="rounded-cartao border border-linha bg-cartao p-6">
          <h1 className="text-[20px] font-bold">Link indisponível</h1>
          <p className="mt-2 text-[14px] text-suave">Este link de acompanhamento expirou ou foi substituído. Fale com a pessoa que conduz o seu processo para receber um novo.</p>
        </section>
      </Moldura>
    );

  const encerrado = d.status !== "ativa" || d.vaga_encerrada;
  const quem = d.cliente ? `${d.cliente}, com processo conduzido por ${d.empresa}` : d.empresa;
  return (
    <Moldura>
      <section className="rounded-cartao border border-linha bg-cartao p-6">
        <p className="text-[14px] text-suave">Olá, {d.primeiro_nome}!</p>
        <h1 className="mt-1 text-[22px] font-bold tracking-[-0.01em]">{d.vaga}</h1>
        <p className="mt-1 text-[14px] text-suave">{quem}</p>
      </section>

      <section className="rounded-cartao border border-linha bg-cartao p-6" aria-labelledby="sit">
        <h2 id="sit" className="text-[16px] font-bold">Sua situação</h2>
        {d.status === "contratada" ? (
          <p className="mt-2 text-[15px]">Processo concluído com a sua contratação. Parabéns!</p>
        ) : encerrado ? (
          <p className="mt-2 text-[15px]">Sua participação neste processo foi encerrada. Veja abaixo as mensagens que enviamos a você.</p>
        ) : (
          <>
            <ol className="mt-4 grid gap-2">
              {d.etapas.map((e, i) => {
                const idxAtual = d.etapas.findIndex((x) => x.atual);
                const passou = idxAtual > -1 && i < idxAtual;
                return (
                  <li key={e.nome + i} aria-current={e.atual ? "step" : undefined} className="flex items-center gap-3">
                    <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-[12px] font-bold ${e.atual ? "bg-pri text-white" : passou ? "bg-ok-claro text-ok" : "bg-claro text-suave"}`}>{passou ? "✓" : i + 1}</span>
                    <span className={e.atual ? "font-semibold" : passou ? "text-suave" : "text-suave"}>{e.nome}{e.atual && <span className="ml-2 text-[12.5px] font-semibold text-pri">você está aqui</span>}</span>
                  </li>
                );
              })}
            </ol>
            <div className="mt-5 rounded-lg bg-pri-claro p-4">
              {d.proximo_retorno ? (
                <p className="text-[15px]">Você terá notícias até <strong>{dataLonga(d.proximo_retorno)}</strong>.</p>
              ) : (
                <p className="text-[15px]">A equipe vai combinar com você a data do próximo retorno.</p>
              )}
            </div>
          </>
        )}
      </section>

      <section className="rounded-cartao border border-linha bg-cartao p-6" aria-labelledby="msgs">
        <h2 id="msgs" className="text-[16px] font-bold">Conversa com a equipe</h2>
        <p className="mt-0.5 text-[13px] text-suave">Mensagens privadas entre você e quem conduz o processo.</p>
        <div role="log" className="mt-4 rounded-lg bg-claro p-3">
          {d.mensagens.length === 0 ? (
            <p className="px-2 py-4 text-center text-[13.5px] text-suave">Nenhuma mensagem ainda.</p>
          ) : (
            <ol className="grid gap-2.5">
              {d.mensagens.map((m, i) => (
                <li key={i} className={`flex ${m.minha ? "justify-end" : "justify-start"}`}>
                  <div className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-[14px] ${m.minha ? "rounded-br-sm bg-pri text-white" : "rounded-bl-sm bg-cartao shadow-[0_1px_2px_rgba(16,24,40,.06)]"}`}>
                    <p className="whitespace-pre-line">{m.texto}</p>
                    <div className={`mt-1 text-[11.5px] ${m.minha ? "text-white/75" : "text-suave"}`}>{m.minha ? "Você" : m.autor || d.empresa} · {m.em ? dataHora(m.em) : ""}</div>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </div>
        {d.pode_responder && <div className="mt-4"><Responder token={token} /></div>}
      </section>
      <p className="text-center text-[12px] text-suave">Página pessoal e privada. Não compartilhe este link.</p>
    </Moldura>
  );
}
