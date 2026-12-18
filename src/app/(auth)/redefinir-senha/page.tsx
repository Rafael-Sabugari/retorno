"use client";
import { useActionState } from "react";
import { redefinirSenha, type Estado } from "@/actions/auth";
import { Aviso, Campo, Cartao, Entrada } from "@/components/ui";
import { BotaoEnviar } from "@/components/app/BotaoEnviar";

export default function RedefinirSenha() {
  const [estado, acao] = useActionState<Estado, FormData>(redefinirSenha, {});
  return (
    <Cartao className="p-6 sm:p-8">
      <h1 className="text-[24px] font-bold tracking-[-0.02em]">Crie uma nova senha</h1>
      <p className="mb-6 mt-1.5 text-suave">Use pelo menos 8 caracteres.</p>
      <form action={acao} className="grid gap-4">
        {estado.erro && <Aviso>{estado.erro}</Aviso>}
        <Campo rotulo="Nova senha"><Entrada name="senha" type="password" autoComplete="new-password" minLength={8} required autoFocus /></Campo>
        <Campo rotulo="Repita a nova senha"><Entrada name="confirmacao" type="password" autoComplete="new-password" minLength={8} required /></Campo>
        <BotaoEnviar pendente="Salvando…" className="w-full">Salvar nova senha</BotaoEnviar>
      </form>
    </Cartao>
  );
}
