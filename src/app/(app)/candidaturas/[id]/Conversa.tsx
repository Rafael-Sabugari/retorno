"use client";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { enviarPeloPortal, marcarLidas } from "@/actions/mensagens";
import { avisoWhatsapp } from "@/actions/links";
import type { Estado } from "@/actions/auth";
import { Aviso, Botao, Texto } from "@/components/ui";
import { BotaoEnviar } from "@/components/app/BotaoEnviar";
import { dataHora } from "@/lib/formato";

export type ItemConversa = { id: string; texto: string; em: string; entrada: boolean; autor: string | null; lida: boolean };

export function Conversa({ candidaturaId, itens, nome, temTelefone, naoLidas }: {
  candidaturaId: string; itens: ItemConversa[]; nome: string; temTelefone: boolean; naoLidas: number;
}) {
  const [estado, acao] = useActionState<Estado, FormData>(enviarPeloPortal, {});
  const [pendente, iniciar] = useTransition();
  const [aviso, setAviso] = useState("");
  const [erro, setErro] = useState("");
  const form = useRef<HTMLFormElement>(null);
  const fim = useRef<HTMLDivElement>(null);
  const primeiro = nome.split(" ")[0];

  // Ao abrir a conversa, as respostas do candidato contam como lidas.
  useEffect(() => { if (naoLidas > 0) void marcarLidas(candidaturaId); }, [candidaturaId, naoLidas]);
  useEffect(() => { fim.current?.scrollIntoView({ block: "nearest" }); }, [itens.length]);

  // Depois de enviar, limpa o campo.
  useEffect(() => { if (estado.ok) form.current?.reset(); }, [estado]);

  const avisar = () => {
    setErro(""); setAviso("");
    // Abre a janela antes da resposta do servidor para o navegador não bloquear o pop-up.
    const janela = window.open("", "_blank");
    iniciar(async () => {
      const r = await avisoWhatsapp(candidaturaId);
      if (r.erro || !r.url) { janela?.close(); setErro(r.erro ?? "Não foi possível abrir o WhatsApp."); return; }
      if (janela) { janela.opener = null; janela.location.href = r.url; } else window.location.href = r.url;
      setAviso(r.novo ? "Criamos um link pessoal novo e ele foi no texto. O WhatsApp abriu: é só enviar." : "O WhatsApp abriu com o aviso e o link pessoal. É só enviar.");
    });
  };

  return (
    <div className="grid gap-4">
      <div className="max-h-[420px] overflow-y-auto rounded-lg bg-claro p-3" aria-label={`Conversa com ${nome}`} role="log">
        {itens.length === 0 ? (
          <p className="px-2 py-6 text-center text-[13px] text-suave">Nenhuma mensagem ainda. O que você escrever aqui aparece na página pessoal de {primeiro}, que pode responder por lá.</p>
        ) : (
          <ol className="grid gap-2.5">
            {itens.map((m) => (
              <li key={m.id} className={`flex ${m.entrada ? "justify-start" : "justify-end"}`}>
                <div className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-[14px] ${m.entrada ? "rounded-bl-sm bg-cartao shadow-[0_1px_2px_rgba(16,24,40,.06)]" : "rounded-br-sm bg-pri text-white"}`}>
                  <p className="whitespace-pre-line">{m.texto}</p>
                  <div className={`mt-1 text-[11.5px] ${m.entrada ? "text-suave" : "text-white/75"}`}>
                    {m.entrada ? primeiro : m.autor ?? "Equipe"} · {dataHora(m.em)}{m.entrada && !m.lida && <strong className="ml-1 text-pri">nova</strong>}
                  </div>
                </div>
              </li>
            ))}
          </ol>
        )}
        <div ref={fim} />
      </div>

      <form ref={form} action={acao} className="grid gap-2">
        <input type="hidden" name="candidatura_id" value={candidaturaId} />
        <Texto name="texto" rows={3} maxLength={5000} required aria-label={`Mensagem para ${primeiro}`} placeholder={`Escreva para ${primeiro}… (ex.: proposta, próximos passos)`} />
        <div className="flex flex-wrap items-center gap-2">
          <BotaoEnviar pendente="Enviando…">Enviar na conversa</BotaoEnviar>
          <Botao type="button" disabled={pendente || !temTelefone} onClick={avisar} title={temTelefone ? undefined : "Cadastre o telefone do candidato"}>
            {pendente ? "Abrindo…" : "Avisar pelo WhatsApp"}
          </Botao>
        </div>
        <p className="text-[12px] text-suave">
          A mensagem fica na página pessoal de {primeiro}. “Avisar pelo WhatsApp” abre o seu WhatsApp com um aviso e o link pessoal — o link não aparece na tela e é único desta pessoa.
        </p>
        {estado.ok && <p role="status" className="text-[13px] font-medium text-ok">{estado.ok}</p>}
        {aviso && <p role="status" className="text-[13px] font-medium text-ok">{aviso}</p>}
        {(estado.erro || erro) && <Aviso>{estado.erro || erro}</Aviso>}
      </form>
    </div>
  );
}
