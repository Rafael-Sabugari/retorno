"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { exigirPapel, sessao } from "@/lib/sessao";
import type { Estado } from "./auth";

const opcional = (max: number) => z.string().trim().max(max).transform((v) => v || null);
const emailOpc = z.union([z.literal(""), z.string().trim().toLowerCase().email("E-mail inválido.")]).transform((v) => v || null);
const BASES = ["consentimento", "execucao_contrato", "legitimo_interesse"] as const;

const dadosCandidato = z.object({
  nome: z.string().trim().min(1, "Informe o nome do candidato.").max(160, "Nome muito longo."),
  email: emailOpc,
  telefone: opcional(40),
  linkedin: opcional(300),
  cidade: opcional(120),
});

export async function adicionarCandidato(_: Estado, form: FormData): Promise<Estado> {
  const s = await exigirPapel("admin", "recrutador");
  const d = dadosCandidato
    .extend({
      vaga_id: z.string().uuid(),
      origem: z.string().trim().max(40).default("manual"),
      base_legal: z.enum(BASES),
      etapa_id: z.preprocess((v) => (v === "" ? undefined : v), z.string().uuid().optional()),
    })
    .safeParse(Object.fromEntries(form));
  if (!d.success) return { erro: d.error.issues[0].message };
  const { vaga_id, origem, base_legal, etapa_id, ...cand } = d.data;
  const eid = s.atual.empresa_id;

  let candidatoId: string | null = null;
  let reaproveitado = false;
  if (cand.email) {
    const { data } = await s.supabase.from("candidatos").select("id").eq("empresa_id", eid).ilike("email", cand.email).is("anonimizado_em", null).maybeSingle();
    if (data) { candidatoId = data.id; reaproveitado = true; }
  }
  if (!candidatoId) {
    const { data, error } = await s.supabase.from("candidatos").insert({ ...cand, empresa_id: eid, origem: origem || "manual", criado_por: s.user.id }).select("id").single();
    if (error) return { erro: "Não foi possível cadastrar o candidato." };
    candidatoId = data.id;
    await s.supabase.from("consentimentos").insert({ empresa_id: eid, candidato_id: candidatoId, base_legal });
  }
  const { data: ct, error } = await s.supabase
    .from("candidaturas")
    .insert({ empresa_id: eid, vaga_id, candidato_id: candidatoId, ...(etapa_id && { etapa_id }) })
    .select("id")
    .single();
  if (error) return { erro: error.code === "23505" ? "Essa pessoa já está nesta vaga." : "Não foi possível adicionar à vaga." };
  revalidatePath(`/vagas/${vaga_id}`);
  redirect(`/candidaturas/${ct.id}?novo=${reaproveitado ? "existente" : "1"}`);
}

export type ResultadoImportacao = { erro?: string; criados?: number; existentes?: number; vinculados?: number; ja_na_vaga?: number; invalidos?: number };

export async function importarCandidatos(vagaId: string, linhas: { nome: string; email?: string; telefone?: string; linkedin?: string; cidade?: string }[], baseLegal: string): Promise<ResultadoImportacao> {
  const s = await exigirPapel("admin", "recrutador");
  const v = z.object({ vaga: z.string().uuid(), base: z.enum(BASES), linhas: z.array(z.record(z.string(), z.string().max(400).optional())).min(1).max(500) })
    .safeParse({ vaga: vagaId, base: baseLegal, linhas });
  if (!v.success) return { erro: linhas.length > 500 ? "Importe no máximo 500 linhas por vez." : "Dados inválidos para importar." };
  const { data, error } = await s.supabase.rpc("importar_candidatos", { p_vaga: v.data.vaga, p_linhas: v.data.linhas, p_base_legal: v.data.base, p_origem: "importacao" });
  if (error) return { erro: /sem_permissao/.test(error.message) ? "Você não tem permissão para importar nesta vaga." : "A importação falhou. Nada foi alterado." };
  revalidatePath(`/vagas/${vagaId}`);
  return data as ResultadoImportacao;
}

async function candidaturaDaEmpresa(id: string) {
  const s = await exigirPapel("admin", "recrutador");
  const { data } = await s.supabase.from("candidaturas").select("id, vaga_id, etapa_id, status").eq("id", id).eq("empresa_id", s.atual.empresa_id).single();
  if (!data) throw new Error("Candidatura não encontrada.");
  return { s, c: data };
}

const revalidar = (c: { id: string; vaga_id: string }) => {
  revalidatePath(`/vagas/${c.vaga_id}`);
  revalidatePath(`/candidaturas/${c.id}`);
};

export async function moverEtapa(form: FormData) {
  const id = z.string().uuid().parse(form.get("id"));
  const etapa = z.string().uuid().parse(form.get("etapa_id"));
  const { s, c } = await candidaturaDaEmpresa(id);
  const { error } = await s.supabase.from("candidaturas").update({ etapa_id: etapa }).eq("id", id).eq("empresa_id", s.atual.empresa_id);
  if (error) throw new Error("Não foi possível mover o candidato.");
  revalidar(c);
}

export async function encerrarCandidatura(form: FormData) {
  const id = z.string().uuid().parse(form.get("id"));
  const tipo = z.enum(["reprovada", "desistiu"]).parse(form.get("tipo"));
  const motivo = z.string().trim().max(500).parse(form.get("motivo") ?? "");
  const { s, c } = await candidaturaDaEmpresa(id);
  const { data: final } = await s.supabase.from("etapas_vaga").select("id").eq("vaga_id", c.vaga_id).eq("tipo", "reprovado").single();
  if (!final) throw new Error("A vaga não tem etapa de encerramento.");
  const { error } = await s.supabase.from("candidaturas").update({ etapa_id: final.id, status: tipo, motivo_saida: motivo || null }).eq("id", id).eq("empresa_id", s.atual.empresa_id);
  if (error) throw new Error("Não foi possível encerrar a candidatura.");
  revalidar(c);
}

/** Volta o candidato para a última etapa ativa em que esteve (ou a primeira). */
export async function reativarCandidatura(form: FormData) {
  const id = z.string().uuid().parse(form.get("id"));
  const { s, c } = await candidaturaDaEmpresa(id);
  const [{ data: etapas }, { data: eventos }] = await Promise.all([
    s.supabase.from("etapas_vaga").select("id, tipo").eq("vaga_id", c.vaga_id).order("ordem"),
    s.supabase.from("eventos").select("dados").eq("candidatura_id", id).eq("acao", "etapa_alterada").order("criado_em", { ascending: false }).limit(10),
  ]);
  const ativas = new Set((etapas ?? []).filter((e) => e.tipo === "ativo").map((e) => e.id));
  const anterior = (eventos ?? []).map((e) => (e.dados as { de?: string }).de).find((de) => de && ativas.has(de));
  const destino = anterior ?? (etapas ?? []).find((e) => e.tipo === "ativo")?.id;
  if (!destino) throw new Error("A vaga não tem etapas ativas.");
  const { error } = await s.supabase.from("candidaturas").update({ etapa_id: destino, status: "ativa" }).eq("id", id).eq("empresa_id", s.atual.empresa_id);
  if (error) throw new Error("Não foi possível reativar.");
  revalidar(c);
}

export async function adicionarNota(_: Estado, form: FormData): Promise<Estado> {
  const s = await exigirPapel("admin", "recrutador");
  const d = z.object({ id: z.string().uuid(), texto: z.string().trim().min(1, "Escreva a nota.").max(5000, "Nota muito longa.") }).safeParse(Object.fromEntries(form));
  if (!d.success) return { erro: d.error.issues[0].message };
  const { error } = await s.supabase.from("notas").insert({ empresa_id: s.atual.empresa_id, candidatura_id: d.data.id, autor_id: s.user.id, texto: d.data.texto });
  if (error) return { erro: "Não foi possível salvar a nota." };
  revalidatePath(`/candidaturas/${d.data.id}`);
  return { ok: "Nota salva. Só a equipe de recrutamento vê." };
}

export async function registrarFeedback(_: Estado, form: FormData): Promise<Estado> {
  const s = await sessao();
  const d = z.object({
    id: z.string().uuid(),
    recomendacao: z.enum(["avancar", "seguir_avaliando", "nao_avancar"], { message: "Escolha uma recomendação." }),
    texto: z.string().trim().max(5000, "Texto muito longo.").default(""),
    visibilidade: z.enum(["interna", "compartilhada"]).default("compartilhada"),
  }).safeParse(Object.fromEntries(form));
  if (!d.success) return { erro: d.error.issues[0].message };
  const { error } = await s.supabase.from("feedbacks").insert({
    empresa_id: s.atual.empresa_id, candidatura_id: d.data.id, autor_id: s.user.id,
    recomendacao: d.data.recomendacao, texto: d.data.texto, visibilidade: s.atual.papel === "gestor" ? "compartilhada" : d.data.visibilidade,
  });
  if (error) return { erro: "Não foi possível registrar o feedback." };
  revalidatePath(`/candidaturas/${d.data.id}`);
  return { ok: "Feedback registrado." };
}

export async function salvarCandidato(_: Estado, form: FormData): Promise<Estado> {
  const s = await exigirPapel("admin", "recrutador");
  const d = dadosCandidato.extend({ id: z.string().uuid() }).safeParse(Object.fromEntries(form));
  if (!d.success) return { erro: d.error.issues[0].message };
  const { id, ...dados } = d.data;
  const { error } = await s.supabase.from("candidatos").update(dados).eq("id", id).eq("empresa_id", s.atual.empresa_id).is("anonimizado_em", null);
  if (error) return { erro: error.code === "23505" ? "Outro candidato já usa esse e-mail." : "Não foi possível salvar." };
  revalidatePath(`/candidatos/${id}`);
  return { ok: "Dados atualizados." };
}

export async function anonimizarCandidato(_: Estado, form: FormData): Promise<Estado> {
  const s = await exigirPapel("admin");
  const d = z.object({ id: z.string().uuid(), confirmacao: z.string(), motivo: z.string().trim().max(500).default("") }).safeParse(Object.fromEntries(form));
  if (!d.success) return { erro: "Dados inválidos." };
  if (d.data.confirmacao.trim().toUpperCase() !== "ANONIMIZAR") return { erro: "Digite ANONIMIZAR para confirmar." };
  const { error } = await s.supabase.rpc("anonimizar_candidato", { p_candidato: d.data.id, p_motivo: d.data.motivo });
  if (error) return { erro: /so_admin/.test(error.message) ? "Só administradores podem anonimizar." : "Não foi possível anonimizar." };
  revalidatePath("/candidatos");
  redirect("/candidatos?anonimizado=1");
}
