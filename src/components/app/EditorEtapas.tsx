"use client";
import { useActionState, useState } from "react";
import type { Estado } from "@/actions/auth";
import { Aviso, Botao, Cartao, Etiqueta } from "@/components/ui";
import { BotaoEnviar } from "@/components/app/BotaoEnviar";

export type Etapa = { id?: string; nome: string; tipo: "ativo" | "contratado" | "reprovado"; prazo_retorno_dias: number; chave?: string };

export function EditorEtapas({ inicial, salvar, titulo = "Etapas do processo", descricao, extras = {}, candidatos = {} }: {
  inicial: Etapa[];
  salvar: (e: Estado, f: FormData) => Promise<Estado>;
  titulo?: string;
  descricao: string;
  extras?: Record<string, string>;
  /** Quantos candidatos há em cada etapa (por id): etapas com candidatos não podem ser removidas. */
  candidatos?: Record<string, number>;
}) {
  const [etapas, setEtapas] = useState<Etapa[]>(inicial.map((e) => ({ ...e, chave: e.id })));
  const [estado, acao] = useActionState<Estado, FormData>(salvar, {});
  const ativas = etapas.filter((e) => e.tipo === "ativo");
  const finais = etapas.filter((e) => e.tipo !== "ativo");
  const atualizar = (chave: string, mud: Partial<Etapa>) => setEtapas((l) => l.map((e) => (e.chave === chave ? { ...e, ...mud } : e)));
  const mover = (i: number, d: number) => {
    const n = [...ativas];
    [n[i], n[i + d]] = [n[i + d], n[i]];
    setEtapas([...n, ...finais]);
  };
  const adicionar = () => setEtapas([...ativas, { nome: "Nova etapa", tipo: "ativo", prazo_retorno_dias: 3, chave: crypto.randomUUID() }, ...finais]);
  const remover = (chave: string) => setEtapas((l) => l.filter((e) => e.chave !== chave));

  const linha = (e: Etapa, i: number, fixa: boolean) => (
    <li key={e.chave} className="grid grid-cols-[28px_1fr] items-center gap-3 px-6 py-3 sm:grid-cols-[28px_1fr_190px_auto]">
      <span className="font-mono text-[12px] text-suave">{fixa ? "" : i + 1}</span>
      <input aria-label="Nome da etapa" value={e.nome} maxLength={60} onChange={(ev) => atualizar(e.chave!, { nome: ev.target.value })}
        className="min-h-10 rounded-lg border border-linha px-3 text-[15px] focus:border-pri focus:outline-none" />
      <label className="col-start-2 flex items-center gap-2 text-[13px] text-suave sm:col-start-auto">
        Retorno em até
        <input type="number" min={1} max={60} value={e.prazo_retorno_dias} aria-label={`Prazo de retorno da etapa ${e.nome}`}
          onChange={(ev) => atualizar(e.chave!, { prazo_retorno_dias: Number(ev.target.value) })}
          className="min-h-10 w-16 rounded-lg border border-linha px-2 text-center text-[15px]" />
        dias
      </label>
      <div className="col-start-2 flex gap-1 sm:col-start-auto">
        {fixa ? <Etiqueta>{e.tipo === "contratado" ? "Contratação" : "Encerramento"}</Etiqueta> : (
          <>
            <Botao type="button" className="min-h-9 w-9 px-0" aria-label="Subir" disabled={i === 0} onClick={() => mover(i, -1)}>↑</Botao>
            <Botao type="button" className="min-h-9 w-9 px-0" aria-label="Descer" disabled={i === ativas.length - 1} onClick={() => mover(i, 1)}>↓</Botao>
            <Botao type="button" variante="perigo" className="min-h-9 w-9 px-0" aria-label={`Remover etapa ${e.nome}`}
              title={e.id && candidatos[e.id] ? "Há candidatos nesta etapa" : undefined}
              disabled={ativas.length <= 2 || Boolean(e.id && candidatos[e.id])} onClick={() => remover(e.chave!)}>×</Botao>
          </>
        )}
      </div>
    </li>
  );

  return (
    <form action={acao}>
      {Object.entries(extras).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <input type="hidden" name="etapas" value={JSON.stringify(etapas.map((e) => ({ id: e.id, nome: e.nome, tipo: e.tipo, prazo_retorno_dias: e.prazo_retorno_dias })))} />
      <Cartao>
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-linha px-6 py-5">
          <div>
            <h2 className="text-[17px] font-bold">{titulo}</h2>
            <p className="mt-1 max-w-xl text-[13px] text-suave">{descricao}</p>
          </div>
          <Botao type="button" onClick={adicionar}>+ Adicionar etapa</Botao>
        </div>
        <ol className="divide-y divide-linha">
          {ativas.map((e, i) => linha(e, i, false))}
          {finais.map((e, i) => linha(e, i, true))}
        </ol>
      </Cartao>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <BotaoEnviar pendente="Salvando…">Salvar etapas</BotaoEnviar>
        {estado.ok && <span role="status" className="text-[13.5px] font-medium text-ok">{estado.ok}</span>}
        {estado.erro && <Aviso>{estado.erro}</Aviso>}
      </div>
    </form>
  );
}
