"use client";
import { useActionState } from "react";
import { criarWorkspace } from "@/actions/workspace";
import type { Estado } from "@/actions/auth";
import { Aviso, Campo, Entrada } from "@/components/ui";
import { BotaoEnviar } from "@/components/app/BotaoEnviar";

export function FormWorkspace({ empresa, nome }: { empresa: string; nome: string }) {
  const [estado, acao] = useActionState<Estado, FormData>(criarWorkspace, {});
  return (
    <form action={acao} className="grid gap-4">
      {estado.erro && <Aviso>{estado.erro}</Aviso>}
      <Campo rotulo="Nome da empresa" obrigatorio><Entrada name="empresa" defaultValue={empresa} required autoFocus /></Campo>
      <Campo rotulo="Seu nome" obrigatorio><Entrada name="nome" defaultValue={nome} required /></Campo>
      <BotaoEnviar pendente="Criando…" className="w-full">Criar workspace</BotaoEnviar>
    </form>
  );
}
