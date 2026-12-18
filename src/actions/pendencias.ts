"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigirPapel, sessao } from "@/lib/sessao";
import { fimDoDia } from "@/lib/formato";
import type { Estado } from "./auth";

const uuidOpc = z.preprocess((v) => (v === "" || v == null ? null : v), z.string().uuid().nullable());

function revalidar() {
  revalidatePath("/pendencias");
  revalidatePath("/inicio");
  revalidatePath("/candidaturas/[id]", "page");
  revalidatePath("/vagas/[id]", "page");
}

export async function criarPendencia(_: Estado, form: FormData): Promise<Estado> {
  const s = await exigirPapel("admin", "recrutador");
  const d = z.object({
    candidatura_id: uuidOpc,
    vaga_id: uuidOpc,
    aguardando: z.enum(["recrutadora", "gestor", "cliente", "candidato"], { message: "Escolha de quem depende." }),
    motivo: z.string().trim().min(2, "Descreva o que está pendente.").max(300),
    proxima_acao: z.string().trim().max(300).default(""),
    prazo: z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]).default(""),
    responsavel_id: uuidOpc,
  }).safeParse(Object.fromEntries(form));
  if (!d.success) return { erro: d.error.issues[0].message };
  if (!d.data.candidatura_id && !d.data.vaga_id) return { erro: "A pendência precisa estar ligada a uma vaga ou candidato." };
  const { error } = await s.supabase.from("pendencias").insert({
    empresa_id: s.atual.empresa_id, candidatura_id: d.data.candidatura_id, vaga_id: d.data.candidatura_id ? null : d.data.vaga_id,
    aguardando: d.data.aguardando, motivo: d.data.motivo, proxima_acao: d.data.proxima_acao,
    prazo: d.data.prazo ? fimDoDia(d.data.prazo) : null, responsavel_id: d.data.responsavel_id,
  });
  if (error) return { erro: /responsavel_invalido/.test(error.message) ? "A pessoa responsável não faz parte da empresa." : "Não foi possível registrar a pendência." };
  revalidar();
  return { ok: "Pendência registrada." };
}

/** Resolver, cancelar ou reabrir (desfazer). Gestores podem resolver as que aguardam por eles. */
export async function mudarPendencia(form: FormData) {
  const s = await sessao();
  const id = z.string().uuid().parse(form.get("id"));
  const status = z.enum(["resolvida", "cancelada", "aberta"]).parse(form.get("status"));
  if (s.atual.papel === "gestor" && status === "cancelada") throw new Error("Só a equipe de recrutamento cancela pendências.");
  const { data, error } = await s.supabase.from("pendencias").update({ status }).eq("id", id).eq("empresa_id", s.atual.empresa_id).select("id");
  if (error || !data?.length) throw new Error("Não foi possível atualizar a pendência.");
  revalidar();
}
