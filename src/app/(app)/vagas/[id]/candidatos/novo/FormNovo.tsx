"use client";
import Link from "next/link";
import { useActionState } from "react";
import { adicionarCandidato } from "@/actions/candidatos";
import type { Estado } from "@/actions/auth";
import { Aviso, Campo, Cartao, Entrada, Selecao } from "@/components/ui";
import { BotaoEnviar } from "@/components/app/BotaoEnviar";
import { BASE_LEGAL, ORIGEM, ORIGENS } from "@/lib/formato";

export function FormNovo({ vagaId, etapas }: { vagaId: string; etapas: { id: string; nome: string }[] }) {
  const [estado, acao] = useActionState<Estado, FormData>(adicionarCandidato, {});
  return (
    <form action={acao} className="grid gap-4">
      <input type="hidden" name="vaga_id" value={vagaId} />
      <Cartao className="grid gap-4 p-6 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Campo rotulo="Nome completo" obrigatorio><Entrada name="nome" required maxLength={160} autoFocus autoComplete="off" /></Campo>
        </div>
        <Campo rotulo="E-mail" ajuda="Se já houver um candidato com este e-mail, reaproveitamos o cadastro.">
          <Entrada name="email" type="email" autoComplete="off" />
        </Campo>
        <Campo rotulo="Telefone / WhatsApp"><Entrada name="telefone" type="tel" maxLength={40} autoComplete="off" /></Campo>
        <Campo rotulo="LinkedIn"><Entrada name="linkedin" maxLength={300} placeholder="linkedin.com/in/…" autoComplete="off" /></Campo>
        <Campo rotulo="Cidade"><Entrada name="cidade" maxLength={120} autoComplete="off" /></Campo>
        <Campo rotulo="Origem">
          <Selecao name="origem" defaultValue="manual">
            {ORIGENS.filter((o) => o !== "importacao").map((o) => <option key={o} value={o}>{ORIGEM[o]}</option>)}
          </Selecao>
        </Campo>
        <Campo rotulo="Etapa inicial">
          <Selecao name="etapa_id" defaultValue="">
            {etapas.map((e, i) => <option key={e.id} value={i === 0 ? "" : e.id}>{e.nome}</option>)}
          </Selecao>
        </Campo>
      </Cartao>
      <Cartao className="grid gap-3 p-6">
        <div>
          <h2 className="text-[15px] font-bold">Privacidade (LGPD)</h2>
          <p className="mt-0.5 text-[13px] text-suave">Com que base vocês tratam os dados desta pessoa. Fica registrado com data.</p>
        </div>
        <Selecao name="base_legal" defaultValue="consentimento" aria-label="Base legal">
          {Object.entries(BASE_LEGAL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Selecao>
      </Cartao>
      {estado.erro && <Aviso>{estado.erro}</Aviso>}
      <div className="flex flex-wrap items-center gap-2">
        <BotaoEnviar pendente="Adicionando…">Adicionar à vaga</BotaoEnviar>
        <Link href={`/vagas/${vagaId}`} className="inline-flex min-h-10 items-center rounded-lg px-4 text-[13.5px] font-semibold hover:bg-claro">Cancelar</Link>
      </div>
    </form>
  );
}
