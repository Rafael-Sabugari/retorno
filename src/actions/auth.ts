"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { supabaseServidor } from "@/lib/supabase/server";
import { env } from "@/lib/env";

export type Estado = { erro?: string; ok?: string; campos?: Record<string, string> };

const email = z.string().trim().toLowerCase().email("Informe um e-mail válido.");
const senha = z.string().min(8, "A senha precisa ter pelo menos 8 caracteres.");

function traduzir(msg: string) {
  if (/invalid login credentials/i.test(msg)) return "E-mail ou senha incorretos.";
  if (/email not confirmed/i.test(msg)) return "Confirme seu e-mail antes de entrar. Procure a mensagem na sua caixa de entrada.";
  if (/already registered|already exists/i.test(msg)) return "Já existe uma conta com este e-mail. Tente entrar.";
  if (/rate limit|too many/i.test(msg)) return "Muitas tentativas seguidas. Aguarde um minuto e tente de novo.";
  if (/weak|pwned/i.test(msg)) return "Essa senha é fraca ou já apareceu em vazamentos. Escolha outra.";
  return "Não foi possível concluir agora. Tente novamente.";
}

function destinoSeguro(v: FormDataEntryValue | null) {
  const s = typeof v === "string" ? v : "";
  return s.startsWith("/") && !s.startsWith("//") ? s : "/inicio";
}

export async function entrar(_: Estado, form: FormData): Promise<Estado> {
  const dados = z.object({ email, senha: z.string().min(1, "Informe a senha.") }).safeParse({
    email: form.get("email"),
    senha: form.get("senha"),
  });
  if (!dados.success) return { erro: dados.error.issues[0].message };
  const supabase = await supabaseServidor();
  const { error } = await supabase.auth.signInWithPassword({ email: dados.data.email, password: dados.data.senha });
  if (error) return { erro: traduzir(error.message) };
  redirect(destinoSeguro(form.get("voltar")));
}

export async function cadastrar(_: Estado, form: FormData): Promise<Estado> {
  const dados = z
    .object({
      empresa: z.string().trim().min(2, "Informe o nome da empresa."),
      nome: z.string().trim().min(2, "Informe seu nome."),
      email,
      senha,
    })
    .safeParse(Object.fromEntries(form));
  if (!dados.success) return { erro: dados.error.issues[0].message };
  const supabase = await supabaseServidor();
  const { data, error } = await supabase.auth.signUp({
    email: dados.data.email,
    password: dados.data.senha,
    options: {
      data: { nome: dados.data.nome, empresa: dados.data.empresa },
      emailRedirectTo: `${env.siteUrl()}/auth/confirmar?proximo=/primeiro-acesso`,
    },
  });
  if (error) return { erro: traduzir(error.message) };
  if (data.session) redirect("/primeiro-acesso");
  return { ok: `Enviamos um link de confirmação para ${dados.data.email}. Abra o e-mail para ativar sua conta.` };
}

export async function esqueciSenha(_: Estado, form: FormData): Promise<Estado> {
  const dados = email.safeParse(form.get("email"));
  if (!dados.success) return { erro: dados.error.issues[0].message };
  const supabase = await supabaseServidor();
  await supabase.auth.resetPasswordForEmail(dados.data, {
    redirectTo: `${env.siteUrl()}/auth/confirmar?proximo=/redefinir-senha`,
  });
  // Mesma resposta exista ou não a conta, para não revelar quem é cliente.
  return { ok: "Se existir uma conta com este e-mail, você vai receber um link para criar uma nova senha." };
}

export async function redefinirSenha(_: Estado, form: FormData): Promise<Estado> {
  const dados = z
    .object({ senha, confirmacao: z.string() })
    .refine((d) => d.senha === d.confirmacao, { message: "As senhas não são iguais." })
    .safeParse(Object.fromEntries(form));
  if (!dados.success) return { erro: dados.error.issues[0].message };
  const supabase = await supabaseServidor();
  const { error } = await supabase.auth.updateUser({ password: dados.data.senha });
  if (error) return { erro: traduzir(error.message) };
  redirect("/inicio?senha=alterada");
}
