"use client";
import { useActionState } from "react";
import Link from "next/link";
import { cadastrar, type Estado } from "@/actions/auth";
import { Aviso, Campo, Entrada } from "@/components/ui";
import { BotaoEnviar } from "@/components/app/BotaoEnviar";

export function FormCadastro() {
  const [estado, acao] = useActionState<Estado, FormData>(cadastrar, {});
  if (estado.ok) return <Aviso tom="ok">{estado.ok}</Aviso>;
  return (
    <form action={acao} className="grid gap-4">
      {estado.erro && <Aviso>{estado.erro}</Aviso>}
      <Campo rotulo="Nome da empresa" obrigatorio>
        <Entrada name="empresa" autoComplete="organization" required />
      </Campo>
      <Campo rotulo="Seu nome" obrigatorio>
        <Entrada name="nome" autoComplete="name" required />
      </Campo>
      <Campo rotulo="Seu e-mail" obrigatorio>
        <Entrada name="email" type="email" autoComplete="email" required />
      </Campo>
      <Campo rotulo="Crie uma senha" obrigatorio ajuda="Pelo menos 8 caracteres.">
        <Entrada name="senha" type="password" autoComplete="new-password" minLength={8} required />
      </Campo>
      <BotaoEnviar pendente="Criando…" className="mt-1 w-full">Criar workspace</BotaoEnviar>
      <p className="text-center text-[13.5px] text-suave">
        Já tem conta? <Link href="/entrar" className="font-semibold text-pri underline underline-offset-4">Entrar</Link>
      </p>
    </form>
  );
}
