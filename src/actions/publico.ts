"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { rpcPorToken } from "@/lib/publico-server";
import type { Estado } from "./auth";
import { supabaseAdmin, supabasePublico } from "@/lib/supabase/server";
import { hashToken } from "@/lib/token";
import { enviarEmail } from "@/lib/email";
import { env } from "@/lib/env";

/**
 * Avisa por e-mail quem cuida da vaga quando o candidato responde.
 * Só na primeira resposta não lida da conversa, para não lotar a caixa de ninguém.
 */
async function avisarEquipe(token: string, texto: string) {
  const adm = supabaseAdmin();
  const { data: acesso } = await adm.from("acessos_externos").select("candidatura_id, empresa_id").eq("token_hash", await hashToken(token)).eq("tipo", "candidato").maybeSingle();
  if (!acesso?.candidatura_id) return;
  const { count } = await adm.from("mensagens").select("*", { count: "exact", head: true }).eq("candidatura_id", acesso.candidatura_id).eq("direcao", "entrada").is("lida_em", null);
  if ((count ?? 0) !== 1) return;
  const { data: ct } = await adm.from("candidaturas").select("id, candidatos(nome), vagas(titulo, responsavel_id)").eq("id", acesso.candidatura_id).single();
  if (!ct) return;
  const vaga = ct.vagas as unknown as { titulo: string; responsavel_id: string | null };
  const nome = (ct.candidatos as unknown as { nome: string }).nome;
  let ids = vaga.responsavel_id ? [vaga.responsavel_id] : [];
  if (!ids.length) {
    const { data: admins } = await adm.from("membros").select("usuario_id").eq("empresa_id", acesso.empresa_id).eq("papel", "admin");
    ids = (admins ?? []).map((a) => a.usuario_id);
  }
  const { data: perfis } = ids.length ? await adm.from("perfis").select("email").in("id", ids) : { data: [] };
  const para = (perfis ?? []).map((p) => p.email).filter(Boolean) as string[];
  const previa = texto.length > 300 ? texto.slice(0, 300) + "…" : texto;
  await enviarEmail({
    para,
    assunto: `${nome.split(" ")[0]} respondeu sobre ${vaga.titulo}`,
    titulo: `${nome} respondeu na conversa`,
    texto: `Vaga: ${vaga.titulo}\n\n“${previa}”`,
    botao: { rotulo: "Abrir conversa", url: `${env.siteUrl()}/candidaturas/${ct.id}#conversa` },
  });
}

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
  try { await avisarEquipe(d.data.token, d.data.texto); } catch (e) { console.error("Aviso de resposta falhou", e); }
  return { ok: "Mensagem enviada. A equipe vai ver por aqui." };
}

/** Candidatura pelo formulário público da vaga. */
export async function candidatarPublico(_: Estado, form: FormData): Promise<Estado> {
  // Campo escondido: robôs preenchem, pessoas não.
  if (String(form.get("site") ?? "") !== "") return { ok: "Candidatura recebida." };
  const d = z.object({
    slug: z.string().regex(/^[a-z0-9-]{6,80}$/),
    nome: z.string().trim().min(2, "Informe seu nome completo.").max(160),
    email: z.string().trim().toLowerCase().email("Informe um e-mail válido."),
    telefone: z.string().trim().max(40).default(""),
    linkedin: z.string().trim().max(300).default(""),
    cidade: z.string().trim().max(120).default(""),
    mensagem: z.string().trim().max(2000, "Mensagem muito longa.").default(""),
    origem: z.string().default("site"),
    consentimento: z.literal("on", { message: "Para se candidatar, é preciso concordar com o uso dos seus dados neste processo." }),
  }).safeParse(Object.fromEntries(form));
  if (!d.success) return { erro: d.error.issues[0].message };
  const { data, error } = await supabasePublico().rpc("candidatar_vaga_publica", {
    p_slug: d.data.slug, p_nome: d.data.nome, p_email: d.data.email, p_telefone: d.data.telefone, p_linkedin: d.data.linkedin,
    p_cidade: d.data.cidade, p_mensagem: d.data.mensagem, p_origem: d.data.origem, p_consentimento: true,
  });
  if (error) {
    return { erro: /indisponivel/.test(error.message) ? "Esta vaga não está mais recebendo candidaturas."
      : /muitas/.test(error.message) ? "Muitas candidaturas agora. Tente de novo em alguns minutos."
      : "Não foi possível enviar sua candidatura. Confira os dados e tente de novo." };
  }
  return { ok: data === "ja_inscrito" ? "Você já está participando deste processo. A equipe vai entrar em contato." : "Candidatura enviada! A equipe vai entrar em contato pelo e-mail ou telefone informado." };
}
