"use client";
import Link from "next/link";
import { useActionState, useState, useTransition } from "react";
import { criarPendencia, mudarPendencia } from "@/actions/pendencias";
import type { Estado } from "@/actions/auth";
import { Aviso, Botao, Campo, Entrada, Etiqueta, Selecao } from "@/components/ui";
import { BotaoEnviar } from "@/components/app/BotaoEnviar";
import { AGUARDANDO, haQuantoTempo, hojeMais, prazoRelativo, type Aguardando } from "@/lib/formato";


export type Pendencia = {
  id: string; aguardando: Aguardando; motivo: string; proxima_acao: string; prazo: string | null; criado_em: string;
  responsavel_nome: string | null; contexto?: { href: string; rotulo: string } | null;
};

export function ItemPendencia({ p, podeResolver, podeCancelar }: { p: Pendencia; podeResolver: boolean; podeCancelar: boolean }) {
  const [pendente, iniciar] = useTransition();
  const [feito, setFeito] = useState<string | null>(null);
  const [erro, setErro] = useState("");
  const mudar = (status: string, depois: string | null) => {
    setErro("");
    const f = new FormData(); f.set("id", p.id); f.set("status", status);
    iniciar(async () => { try { await mudarPendencia(f); setFeito(depois); } catch (e) { setErro(e instanceof Error ? e.message : "Erro"); } });
  };
  const ag = AGUARDANDO[p.aguardando];
  const rel = p.prazo ? prazoRelativo(p.prazo) : null;

  if (feito)
    return (
      <li role="status" className="flex flex-wrap items-center gap-2 px-5 py-3 text-[13.5px]">
        <span className="text-ok">{feito}</span>
        <button disabled={pendente} className="font-semibold text-pri underline underline-offset-4" onClick={() => mudar("aberta", null)}>Desfazer</button>
      </li>
    );

  return (
    <li className="grid gap-1.5 px-5 py-3.5">
      <div className="flex flex-wrap items-center gap-2">
        <Etiqueta tom={ag.tom}>{ag.nome}</Etiqueta>
        {rel && <Etiqueta tom={rel.tom}>prazo {rel.texto}</Etiqueta>}
        <span className="text-[12px] text-suave">aberta {haQuantoTempo(p.criado_em)}{p.responsavel_nome && ` · com ${p.responsavel_nome}`}</span>
      </div>
      <div className="font-semibold">{p.motivo}</div>
      {p.proxima_acao && <div className="text-[13px] text-suave">Próximo passo: {p.proxima_acao}</div>}
      {p.contexto && <Link href={p.contexto.href} className="w-fit text-[13px] font-semibold text-pri hover:underline">{p.contexto.rotulo}</Link>}
      {(podeResolver || podeCancelar) && (
        <div className="mt-1 flex flex-wrap gap-2">
          {podeResolver && <Botao className="min-h-9" variante="primario" disabled={pendente} onClick={() => mudar("resolvida", "Pendência resolvida.")}>Resolvida</Botao>}
          {podeCancelar && <Botao className="min-h-9" variante="fantasma" disabled={pendente} onClick={() => mudar("cancelada", "Pendência cancelada.")}>Não é mais necessária</Botao>}
        </div>
      )}
      {erro && <p role="alert" className="text-[12.5px] font-medium text-atraso">{erro}</p>}
    </li>
  );
}

export function NovaPendencia({ candidaturaId, vagaId, pessoas, consultoria }: { candidaturaId?: string; vagaId?: string; pessoas: { id: string; nome: string }[]; consultoria: boolean }) {
  const [estado, acao] = useActionState<Estado, FormData>(criarPendencia, {});
  const [aberto, setAberto] = useState(false);
  const [visto, setVisto] = useState(estado);
  if (estado !== visto) { setVisto(estado); if (estado.ok) setAberto(false); }

  if (!aberto)
    return (
      <div className="flex flex-wrap items-center gap-3">
        <Botao className="min-h-9" onClick={() => setAberto(true)}>+ Registrar pendência</Botao>
        {estado.ok && <span role="status" className="text-[13px] text-ok">{estado.ok}</span>}
      </div>
    );
  return (
    <form action={acao} className="grid gap-3 rounded-lg bg-claro p-4 sm:grid-cols-2">
      <input type="hidden" name="candidatura_id" value={candidaturaId ?? ""} />
      <input type="hidden" name="vaga_id" value={vagaId ?? ""} />
      <div className="sm:col-span-2">
        <Campo rotulo="O que está pendente?" obrigatorio>
          <Entrada name="motivo" maxLength={300} required autoFocus placeholder="Ex.: aprovação da faixa salarial" />
        </Campo>
      </div>
      <Campo rotulo="Depende de quem?">
        <Selecao name="aguardando" defaultValue="gestor">
          <option value="recrutadora">Da equipe (ação nossa)</option>
          <option value="gestor">Do gestor</option>
          {consultoria && <option value="cliente">Do cliente</option>}
          <option value="candidato">Do candidato</option>
        </Selecao>
      </Campo>
      <Campo rotulo="Pessoa responsável">
        <Selecao name="responsavel_id" defaultValue="">
          <option value="">Não definida</option>
          {pessoas.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
        </Selecao>
      </Campo>
      <Campo rotulo="Próximo passo"><Entrada name="proxima_acao" maxLength={300} placeholder="Ex.: cobrar o gestor na sexta" /></Campo>
      <Campo rotulo="Prazo"><Entrada type="date" name="prazo" min={hojeMais(0)} /></Campo>
      <div className="flex gap-2 sm:col-span-2">
        <BotaoEnviar pendente="Salvando…">Registrar</BotaoEnviar>
        <Botao type="button" variante="fantasma" onClick={() => setAberto(false)}>Cancelar</Botao>
      </div>
      {estado.erro && <div className="sm:col-span-2"><Aviso>{estado.erro}</Aviso></div>}
    </form>
  );
}
