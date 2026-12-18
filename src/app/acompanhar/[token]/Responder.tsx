"use client";
import { useActionState, useEffect, useRef } from "react";
import { responderCandidato } from "@/actions/publico";
import type { Estado } from "@/actions/auth";
import { Aviso, Texto } from "@/components/ui";
import { BotaoEnviar } from "@/components/app/BotaoEnviar";

export function Responder({ token }: { token: string }) {
  const [estado, acao] = useActionState<Estado, FormData>(responderCandidato, {});
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => { if (estado.ok) form.current?.reset(); }, [estado]);
  return (
    <form ref={form} action={acao} className="grid gap-2">
      <input type="hidden" name="token" value={token} />
      <label htmlFor="resposta" className="text-[13.5px] font-semibold">Escreva para a equipe</label>
      <Texto id="resposta" name="texto" rows={3} maxLength={2000} required placeholder="Sua dúvida ou resposta…" />
      <div className="flex flex-wrap items-center gap-3">
        <BotaoEnviar pendente="Enviando…">Enviar mensagem</BotaoEnviar>
        {estado.ok && <span role="status" className="text-[13px] font-medium text-ok">{estado.ok}</span>}
      </div>
      {estado.erro && <Aviso>{estado.erro}</Aviso>}
    </form>
  );
}
