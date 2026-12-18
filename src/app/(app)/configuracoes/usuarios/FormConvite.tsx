"use client";
import { useActionState, useEffect, useRef } from "react";
import { convidar } from "@/actions/config";
import type { Estado } from "@/actions/auth";
import { Aviso, Campo, Entrada, Selecao } from "@/components/ui";
import { BotaoEnviar } from "@/components/app/BotaoEnviar";

export function FormConvite() {
  const [estado, acao] = useActionState<Estado, FormData>(convidar, {});
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (estado.ok) ref.current?.reset(); }, [estado]);
  return (
    <form ref={ref} action={acao} className="grid gap-4">
      {estado.erro && <Aviso>{estado.erro}</Aviso>}
      {estado.ok && <Aviso tom="ok">{estado.ok}</Aviso>}
      <div className="grid gap-4 sm:grid-cols-[1fr_200px_auto] sm:items-end">
        <Campo rotulo="E-mail"><Entrada name="email" type="email" required placeholder="nome@empresa.com.br" /></Campo>
        <Campo rotulo="Papel">
          <Selecao name="papel" defaultValue="recrutador">
            <option value="recrutador">Recrutadora</option>
            <option value="gestor">Gestor</option>
            <option value="admin">Admin</option>
          </Selecao>
        </Campo>
        <BotaoEnviar pendente="Enviando…">Convidar usuário</BotaoEnviar>
      </div>
    </form>
  );
}
