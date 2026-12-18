"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigirPapel } from "@/lib/sessao";
import type { Estado } from "./auth";

const canal = z.enum(["whatsapp", "email", "telefone", "linkedin", "pessoalmente", "outro"]);

function revalidar(cid: string) {
  revalidatePath(`/candidaturas/${cid}`);
  revalidatePath("/retornos");
}

/** Salva a mensagem como "preparada" (ou já "enviada", quando a pessoa registra algo que fez fora do Retorno). */
export async function prepararMensagem(_: Estado & { id?: string }, form: FormData): Promise<Estado & { id?: string }> {
  const s = await exigirPapel("admin", "recrutador");
  const d = z.object({
    candidatura_id: z.string().uuid(),
    canal,
    assunto: z.string().trim().max(200).default(""),
    texto: z.string().trim().min(1, "Escreva a mensagem.").max(5000, "Mensagem muito longa."),
    modelo_id: z.preprocess((v) => (v === "" ? null : v), z.string().uuid().nullable()),
    ja_enviada: z.string().optional(),
  }).safeParse(Object.fromEntries(form));
  if (!d.success) return { erro: d.error.issues[0].message };
  if (/\{\w+\}/.test(d.data.texto)) return { erro: "Ainda há campos entre chaves no texto, como {prazo}. Complete antes de salvar." };
  const { data, error } = await s.supabase.from("mensagens").insert({
    empresa_id: s.atual.empresa_id, candidatura_id: d.data.candidatura_id, canal: d.data.canal,
    assunto: d.data.assunto || null, texto: d.data.texto, modelo_id: d.data.modelo_id,
    estado: d.data.ja_enviada ? "enviada" : "preparada",
  }).select("id").single();
  if (error) return { erro: "Não foi possível salvar a mensagem." };
  revalidar(d.data.candidatura_id);
  return { ok: d.data.ja_enviada ? "Envio registrado no histórico." : "Mensagem preparada. Agora envie pelo seu WhatsApp ou e-mail e confirme aqui.", id: data.id };
}

/**
 * Atualiza o estado de uma mensagem. "enviada" só acontece por clique de uma pessoa,
 * e o banco registra quem confirmou e quando. Opcionalmente conta como o retorno prometido.
 */
export async function mudarEstadoMensagem(form: FormData) {
  const s = await exigirPapel("admin", "recrutador");
  const id = z.string().uuid().parse(form.get("id"));
  const cid = z.string().uuid().parse(form.get("candidatura_id"));
  const estado = z.enum(["copiada", "aberta", "enviada", "descartada"]).parse(form.get("estado"));
  const { data, error } = await s.supabase.from("mensagens").update({ estado }).eq("id", id).eq("empresa_id", s.atual.empresa_id).not("estado", "in", "(enviada,descartada)").select("id");
  if (error) throw new Error("Não foi possível atualizar a mensagem.");
  if (!data?.length) throw new Error("Essa mensagem já foi finalizada.");
  if (estado === "enviada") {
    const cumpre = form.get("cumpre_retorno") === "on";
    const informa = form.get("informa_prazo") === "on";
    if (cumpre || informa) {
      const { data: comp } = await s.supabase.from("compromissos_resposta").select("id, comunicado_em").eq("candidatura_id", cid).eq("status", "aberto").maybeSingle();
      if (comp) {
        const mud: Record<string, unknown> = {};
        if (cumpre) mud.status = "cumprido";
        if (informa && !comp.comunicado_em) mud.comunicado_em = new Date().toISOString();
        if (Object.keys(mud).length) await s.supabase.from("compromissos_resposta").update(mud).eq("id", comp.id).eq("empresa_id", s.atual.empresa_id);
      }
    }
  }
  revalidar(cid);
}

// ---------- Modelos ----------
const modelo = z.object({
  id: z.preprocess((v) => (v === "" ? null : v), z.string().uuid().nullable()),
  nome: z.string().trim().min(1, "Dê um nome ao modelo.").max(80),
  descricao: z.string().trim().max(200).default(""),
  assunto: z.string().trim().max(200).default(""),
  corpo: z.string().trim().min(1, "Escreva o texto do modelo.").max(5000),
});

export async function salvarModelo(_: Estado, form: FormData): Promise<Estado> {
  const s = await exigirPapel("admin", "recrutador");
  const d = modelo.safeParse(Object.fromEntries(form));
  if (!d.success) return { erro: d.error.issues[0].message };
  const { id, ...linha } = d.data;
  const { error } = id
    ? await s.supabase.from("modelos_mensagem").update(linha).eq("id", id).eq("empresa_id", s.atual.empresa_id)
    : await s.supabase.from("modelos_mensagem").insert({ ...linha, empresa_id: s.atual.empresa_id });
  if (error) return { erro: "Não foi possível salvar o modelo." };
  revalidatePath("/modelos");
  return { ok: id ? "Modelo atualizado." : "Modelo criado." };
}

export async function excluirModelo(form: FormData) {
  const s = await exigirPapel("admin", "recrutador");
  const id = z.string().uuid().parse(form.get("id"));
  const { error } = await s.supabase.from("modelos_mensagem").delete().eq("id", id).eq("empresa_id", s.atual.empresa_id);
  if (error) throw new Error("Não foi possível excluir o modelo.");
  revalidatePath("/modelos");
}

/** Mensagem pela conversa do Retorno: aparece na página pessoal do candidato assim que você envia. */
export async function enviarPeloPortal(_: Estado, form: FormData): Promise<Estado> {
  const s = await exigirPapel("admin", "recrutador");
  const d = z.object({ candidatura_id: z.string().uuid(), texto: z.string().trim().min(1, "Escreva a mensagem.").max(5000) }).safeParse(Object.fromEntries(form));
  if (!d.success) return { erro: d.error.issues[0].message };
  const { error } = await s.supabase.from("mensagens").insert({
    empresa_id: s.atual.empresa_id, candidatura_id: d.data.candidatura_id, canal: "portal", texto: d.data.texto, estado: "enviada", direcao: "saida",
  });
  if (error) return { erro: "Não foi possível enviar." };
  revalidar(d.data.candidatura_id);
  revalidatePath("/mensagens");
  return { ok: "Mensagem publicada na página do candidato." };
}

/** Marca como lidas as respostas do candidato nesta candidatura. */
export async function marcarLidas(candidaturaId: string) {
  const s = await exigirPapel("admin", "recrutador");
  const id = z.string().uuid().parse(candidaturaId);
  await s.supabase.from("mensagens").update({ lida_em: new Date().toISOString() }).eq("candidatura_id", id).eq("empresa_id", s.atual.empresa_id).eq("direcao", "entrada").is("lida_em", null);
  revalidatePath("/", "layout");
}
