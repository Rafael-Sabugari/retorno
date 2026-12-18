"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigirPapel } from "@/lib/sessao";
import { fimDoDia, hojeMais } from "@/lib/formato";
import type { Estado } from "./auth";

const dia = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Escolha uma data.")
  .refine((d) => d >= hojeMais(0), "A data precisa ser hoje ou depois.")
  .refine((d) => d <= hojeMais(120), "Escolha uma data em até 120 dias.");

function revalidar(candidaturaId: string) {
  revalidatePath(`/candidaturas/${candidaturaId}`);
  revalidatePath("/retornos");
  revalidatePath("/inicio");
  revalidatePath("/vagas/[id]", "page");
}

export async function definirPrazo(_: Estado, form: FormData): Promise<Estado> {
  const s = await exigirPapel("admin", "recrutador");
  const d = z.object({ candidatura_id: z.string().uuid(), data: dia, comunicado: z.string().optional() }).safeParse(Object.fromEntries(form));
  if (!d.success) return { erro: d.error.issues[0].message };
  const { error } = await s.supabase.from("compromissos_resposta").insert({
    empresa_id: s.atual.empresa_id, candidatura_id: d.data.candidatura_id, prometido_para: fimDoDia(d.data.data),
    comunicado_em: d.data.comunicado ? new Date().toISOString() : null,
  });
  if (error) return { erro: error.code === "23505" ? "Já existe um prazo em aberto. Use “Remarcar”." : "Não foi possível salvar o prazo." };
  revalidar(d.data.candidatura_id);
  return { ok: "Prazo de retorno combinado." };
}

export async function remarcarPrazo(_: Estado, form: FormData): Promise<Estado> {
  const s = await exigirPapel("admin", "recrutador");
  const d = z.object({
    id: z.string().uuid(), candidatura_id: z.string().uuid(), data: dia,
    motivo: z.string().trim().min(3, "Explique o motivo da remarcação.").max(300),
    comunicado: z.string().optional(),
  }).safeParse(Object.fromEntries(form));
  if (!d.success) return { erro: d.error.issues[0].message };
  const { error } = await s.supabase.rpc("remarcar_compromisso", { p_id: d.data.id, p_nova: fimDoDia(d.data.data), p_motivo: d.data.motivo, p_comunicado: Boolean(d.data.comunicado) });
  if (error) return { erro: /nao_encontrado/.test(error.message) ? "Esse prazo já foi encerrado. Atualize a página." : "Não foi possível remarcar." };
  revalidar(d.data.candidatura_id);
  return { ok: "Prazo remarcado. O motivo ficou no histórico." };
}

async function atualizar(form: FormData, mud: Record<string, unknown>, deStatus = "aberto") {
  const s = await exigirPapel("admin", "recrutador");
  const id = z.string().uuid().parse(form.get("id"));
  const cid = z.string().uuid().parse(form.get("candidatura_id"));
  const { data, error } = await s.supabase.from("compromissos_resposta").update(mud).eq("id", id).eq("empresa_id", s.atual.empresa_id).eq("status", deStatus).select("id");
  if (error) throw new Error(error.code === "23505" ? "Já existe outro prazo em aberto." : "Não foi possível atualizar o prazo.");
  if (!data?.length) throw new Error("Esse prazo mudou enquanto você olhava. Atualize a página.");
  revalidar(cid);
}

/** O candidato recebeu o retorno prometido. */
export async function cumprirPrazo(form: FormData) {
  await atualizar(form, { status: "cumprido" });
}

/** Desfaz o "cumprido" (volta a ficar em aberto). */
export async function reabrirPrazo(form: FormData) {
  await atualizar(form, { status: "aberto" }, "cumprido");
}

/** O prazo foi informado ao candidato (registro de comunicação). */
export async function marcarComunicado(form: FormData) {
  await atualizar(form, { comunicado_em: new Date().toISOString() });
}
