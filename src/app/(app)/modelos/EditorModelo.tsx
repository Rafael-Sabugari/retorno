"use client";
import { useActionState, useRef, useState, useTransition } from "react";
import { excluirModelo, salvarModelo } from "@/actions/mensagens";
import type { Estado } from "@/actions/auth";
import { Aviso, Botao, Campo, Cartao, Entrada, Texto } from "@/components/ui";
import { BotaoEnviar } from "@/components/app/BotaoEnviar";
import { VARIAVEIS } from "@/lib/modelos";

type Modelo = { id?: string; nome: string; descricao: string; assunto: string; corpo: string };

export function EditorModelo({ m, novo }: { m?: Modelo; novo?: boolean }) {
  const [estado, acao] = useActionState<Estado, FormData>(salvarModelo, {});
  const [editando, setEditando] = useState(false);
  const [confirmar, setConfirmar] = useState(false);
  const [erro, setErro] = useState("");
  const [pendente, iniciar] = useTransition();
  const corpo = useRef<HTMLTextAreaElement>(null);

  const [visto, setVisto] = useState(estado);
  if (estado !== visto) { setVisto(estado); if (estado.ok) setEditando(false); }

  const inserir = (v: string) => {
    const t = corpo.current;
    if (!t) return;
    const ini = t.selectionStart, fim = t.selectionEnd;
    t.setRangeText(`{${v}}`, ini, fim, "end");
    t.focus();
  };

  if (!editando) {
    if (novo)
      return (
        <div className="flex flex-wrap items-center gap-3">
          <Botao variante="primario" onClick={() => setEditando(true)}>+ Novo modelo</Botao>
          {estado.ok && <span role="status" className="text-[13px] font-medium text-ok">{estado.ok}</span>}
        </div>
      );
    return (
      <Cartao className="p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-[16px] font-bold">{m!.nome}</h2>
            {m!.descricao && <p className="text-[13px] text-suave">{m!.descricao}</p>}
          </div>
          <div className="flex gap-2">
            <Botao className="min-h-9" onClick={() => setEditando(true)}>Editar</Botao>
            {!confirmar ? <Botao variante="perigo" className="min-h-9" onClick={() => setConfirmar(true)}>Excluir</Botao> : (
              <span className="flex items-center gap-2 text-[13px]">
                Excluir “{m!.nome}”?
                <button disabled={pendente} className="font-semibold text-atraso underline underline-offset-4" onClick={() => {
                  const f = new FormData(); f.set("id", m!.id!);
                  iniciar(async () => { try { await excluirModelo(f); } catch (e) { setErro(e instanceof Error ? e.message : "Erro"); } });
                }}>Sim, excluir</button>
                <button className="font-semibold underline underline-offset-4" onClick={() => setConfirmar(false)}>Cancelar</button>
              </span>
            )}
          </div>
        </div>
        {m!.assunto && <div className="mt-3 text-[13px]"><span className="text-suave">Assunto:</span> {m!.assunto}</div>}
        <p className="mt-2 whitespace-pre-line rounded-lg bg-claro p-3 text-[13.5px]">{m!.corpo}</p>
        {estado.ok && <p role="status" className="mt-2 text-[13px] text-ok">{estado.ok}</p>}
        {erro && <p role="alert" className="mt-2 text-[13px] text-atraso">{erro}</p>}
      </Cartao>
    );
  }

  return (
    <Cartao className="p-5">
      <form action={acao} className="grid gap-3">
        <input type="hidden" name="id" value={m?.id ?? ""} />
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo rotulo="Nome do modelo" obrigatorio><Entrada name="nome" defaultValue={m?.nome} maxLength={80} required autoFocus /></Campo>
          <Campo rotulo="Quando usar"><Entrada name="descricao" defaultValue={m?.descricao} maxLength={200} /></Campo>
        </div>
        <Campo rotulo="Assunto (para e-mail)"><Entrada name="assunto" defaultValue={m?.assunto} maxLength={200} /></Campo>
        <Campo rotulo="Texto" obrigatorio>
          <Texto ref={corpo} name="corpo" defaultValue={m?.corpo} rows={8} maxLength={5000} required />
        </Campo>
        <div className="flex flex-wrap items-center gap-1.5 text-[12.5px]">
          <span className="text-suave">Inserir:</span>
          {VARIAVEIS.map((v) => (
            <button key={v.chave} type="button" title={v.descricao} onClick={() => inserir(v.chave)}
              className="rounded-md border border-linha bg-cartao px-2 py-1 font-mono hover:border-pri hover:text-pri">{`{${v.chave}}`}</button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <BotaoEnviar pendente="Salvando…">Salvar modelo</BotaoEnviar>
          <Botao type="button" variante="fantasma" onClick={() => setEditando(false)}>Cancelar</Botao>
        </div>
        {estado.erro && <Aviso>{estado.erro}</Aviso>}
      </form>
    </Cartao>
  );
}
