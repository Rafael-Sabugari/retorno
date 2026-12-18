"use client";
import { useActionState } from "react";
import Link from "next/link";
import { esqueciSenha, type Estado } from "@/actions/auth";
import { Aviso, Campo, Cartao, Entrada } from "@/components/ui";
import { BotaoEnviar } from "@/components/app/BotaoEnviar";

export default function EsqueciSenha() {
  const [estado, acao] = useActionState<Estado, FormData>(esqueciSenha, {});
  return (
    <Cartao className="p-6 sm:p-8">
      <h1 className="text-[24px] font-bold tracking-[-0.02em]">Esqueci minha senha</h1>
      <p className="mb-6 mt-1.5 text-suave">Informe seu e-mail e enviaremos um link para criar uma nova senha.</p>
      {estado.ok ? (
        <Aviso tom="ok">{estado.ok}</Aviso>
      ) : (
        <form action={acao} className="grid gap-4">
          {estado.erro && <Aviso>{estado.erro}</Aviso>}
          <Campo rotulo="Seu e-mail">
            <Entrada name="email" type="email" autoComplete="email" required autoFocus />
          </Campo>
          <BotaoEnviar pendente="Enviando…" className="w-full">Enviar link</BotaoEnviar>
        </form>
      )}
      <p className="mt-5 text-center text-[13.5px]"><Link href="/entrar" className="font-semibold text-pri underline underline-offset-4">Voltar para entrar</Link></p>
    </Cartao>
  );
}
