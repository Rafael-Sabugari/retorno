"use client";
import { useActionState } from "react";
import { salvarCandidato } from "@/actions/candidatos";
import type { Estado } from "@/actions/auth";
import { Aviso, Campo, Entrada } from "@/components/ui";
import { BotaoEnviar } from "@/components/app/BotaoEnviar";

type Dados = { id: string; nome: string; email: string | null; telefone: string | null; linkedin: string | null; cidade: string | null };

export function FormDados({ c }: { c: Dados }) {
  const [estado, acao] = useActionState<Estado, FormData>(salvarCandidato, {});
  return (
    <form action={acao} className="grid gap-4 sm:grid-cols-2">
      <input type="hidden" name="id" value={c.id} />
      <div className="sm:col-span-2"><Campo rotulo="Nome" obrigatorio><Entrada name="nome" defaultValue={c.nome} required maxLength={160} /></Campo></div>
      <Campo rotulo="E-mail"><Entrada name="email" type="email" defaultValue={c.email ?? ""} /></Campo>
      <Campo rotulo="Telefone"><Entrada name="telefone" defaultValue={c.telefone ?? ""} maxLength={40} /></Campo>
      <Campo rotulo="LinkedIn"><Entrada name="linkedin" defaultValue={c.linkedin ?? ""} maxLength={300} /></Campo>
      <Campo rotulo="Cidade"><Entrada name="cidade" defaultValue={c.cidade ?? ""} maxLength={120} /></Campo>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
        <BotaoEnviar pendente="Salvando…">Salvar dados</BotaoEnviar>
        {estado.ok && <span role="status" className="text-[13px] font-medium text-ok">{estado.ok}</span>}
      </div>
      {estado.erro && <div className="sm:col-span-2"><Aviso>{estado.erro}</Aviso></div>}
    </form>
  );
}
