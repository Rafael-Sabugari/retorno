"use client";
import { useActionState } from "react";
import Link from "next/link";
import { entrar, type Estado } from "@/actions/auth";
import { Aviso, Campo, Entrada } from "@/components/ui";
import { BotaoEnviar } from "@/components/app/BotaoEnviar";

export function FormEntrar({ voltar, aviso }: { voltar?: string; aviso?: string }) {
  const [estado, acao] = useActionState<Estado, FormData>(entrar, {});
  return (
    <form action={acao} className="grid gap-4">
      {aviso && <Aviso tom="ok">{aviso}</Aviso>}
      {estado.erro && <Aviso>{estado.erro}</Aviso>}
      <input type="hidden" name="voltar" value={voltar ?? ""} />
      <Campo rotulo="Seu e-mail">
        <Entrada name="email" type="email" autoComplete="email" required autoFocus />
      </Campo>
      <Campo rotulo="Sua senha">
        <Entrada name="senha" type="password" autoComplete="current-password" required />
      </Campo>
      <BotaoEnviar pendente="Entrando…" className="mt-1 w-full">Entrar</BotaoEnviar>
      <div className="flex flex-wrap justify-between gap-2 text-[13.5px]">
        <Link href="/esqueci-senha" className="font-semibold text-pri underline underline-offset-4">Esqueci minha senha</Link>
        <Link href="/cadastro" className="font-semibold text-pri underline underline-offset-4">Criar conta</Link>
      </div>
    </form>
  );
}
