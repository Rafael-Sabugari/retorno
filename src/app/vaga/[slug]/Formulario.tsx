"use client";
import { useActionState } from "react";
import { candidatarPublico } from "@/actions/publico";
import type { Estado } from "@/actions/auth";
import { Aviso, Campo, Entrada, Texto } from "@/components/ui";
import { BotaoEnviar } from "@/components/app/BotaoEnviar";

export function Formulario({ slug, origem, empresa }: { slug: string; origem: string; empresa: string }) {
  const [estado, acao] = useActionState<Estado, FormData>(candidatarPublico, {});
  if (estado.ok)
    return (
      <div role="status" className="rounded-lg border border-ok/30 bg-ok-claro p-5">
        <div className="text-[16px] font-bold text-ok">Pronto!</div>
        <p className="mt-1 text-[14px]">{estado.ok}</p>
      </div>
    );
  return (
    <form action={acao} className="grid gap-4 sm:grid-cols-2">
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="origem" value={origem} />
      <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label>Site<input name="site" tabIndex={-1} autoComplete="off" /></label>
      </div>
      <div className="sm:col-span-2"><Campo rotulo="Nome completo" obrigatorio><Entrada name="nome" required maxLength={160} autoComplete="name" /></Campo></div>
      <Campo rotulo="E-mail" obrigatorio><Entrada name="email" type="email" required autoComplete="email" /></Campo>
      <Campo rotulo="Telefone / WhatsApp"><Entrada name="telefone" type="tel" maxLength={40} autoComplete="tel" /></Campo>
      <Campo rotulo="Perfil no LinkedIn"><Entrada name="linkedin" maxLength={300} placeholder="linkedin.com/in/seu-perfil" autoComplete="url" /></Campo>
      <Campo rotulo="Cidade"><Entrada name="cidade" maxLength={120} autoComplete="address-level2" /></Campo>
      <div className="sm:col-span-2">
        <Campo rotulo="Quer contar algo para a equipe? (opcional)"><Texto name="mensagem" rows={4} maxLength={2000} /></Campo>
      </div>
      <label className="flex items-start gap-2.5 text-[13px] sm:col-span-2">
        <input type="checkbox" name="consentimento" required className="mt-0.5 h-4 w-4 accent-[var(--color-pri)]" />
        <span>Concordo que {empresa} use meus dados para este processo seletivo, conforme a LGPD. Posso pedir acesso ou exclusão a qualquer momento.</span>
      </label>
      <div className="sm:col-span-2"><BotaoEnviar pendente="Enviando…">Enviar candidatura</BotaoEnviar></div>
      {estado.erro && <div className="sm:col-span-2"><Aviso>{estado.erro}</Aviso></div>}
    </form>
  );
}
