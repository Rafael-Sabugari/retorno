"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { rpcPorToken } from "@/lib/publico-server";
import type { Estado } from "./auth";

/** Ações do portal do cliente: só funcionam com um link válido; o banco confere tudo. */
export async function registrarParecerCliente(_: Estado, form: FormData): Promise<Estado> {
  const d = z.object({
    token: z.string(),
    candidatura: z.string().uuid(),
    recomendacao: z.enum(["avancar", "seguir_avaliando", "nao_avancar"], { message: "Escolha uma opção." }),
    texto: z.string().trim().max(3000).default(""),
    nome: z.string().trim().min(2, "Informe seu nome.").max(100),
  }).safeParse(Object.fromEntries(form));
  if (!d.success) return { erro: d.error.issues[0].message };
  const { error } = await rpcPorToken("portal_registrar_parecer", d.data.token, {
    p_candidatura: d.data.candidatura, p_recomendacao: d.data.recomendacao, p_texto: d.data.texto, p_nome: d.data.nome,
  });
  if (error) return { erro: /muitos/.test(error.message) ? "Muitos pareceres em pouco tempo. Tente mais tarde." : "Não foi possível registrar. O link pode ter expirado." };
  revalidatePath(`/cliente/${d.data.token}`);
  return { ok: "Parecer enviado à equipe de recrutamento. Obrigado!" };
}

export async function resolverPendenciaCliente(form: FormData) {
  const token = z.string().parse(form.get("token"));
  const id = z.string().uuid().parse(form.get("id"));
  const { error } = await rpcPorToken("portal_resolver_pendencia", token, { p_pendencia: id });
  if (error) throw new Error("Não foi possível atualizar.");
  revalidatePath(`/cliente/${token}`);
}

/** Resposta do candidato pela página pessoal dele. */
export async function responderCandidato(_: Estado, form: FormData): Promise<Estado> {
  const d = z.object({ token: z.string(), texto: z.string().trim().min(1, "Escreva sua mensagem.").max(2000, "Mensagem muito longa (até 2.000 caracteres).") })
    .safeParse(Object.fromEntries(form));
  if (!d.success) return { erro: d.error.issues[0].message };
  const { error } = await rpcPorToken("candidato_responder", d.data.token, { p_texto: d.data.texto });
  if (error) {
    return { erro: /muitas/.test(error.message) ? "Você enviou muitas mensagens em pouco tempo. Tente de novo mais tarde."
      : /encerrada/.test(error.message) ? "Esta conversa foi encerrada." : "Não foi possível enviar. O link pode ter expirado." };
  }
  revalidatePath(`/acompanhar/${d.data.token}`);
  return { ok: "Mensagem enviada. A equipe vai ver por aqui." };
}
