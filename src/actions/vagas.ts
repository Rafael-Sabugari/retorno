"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { exigirPapel } from "@/lib/sessao";

export type EstadoVaga = { erro?: string; passo?: number; ok?: string };

const vazioParaNulo = (v: unknown) => (typeof v === "string" && v.trim() === "" ? null : v);
const dinheiro = z.preprocess(
  (v) => {
    const t = vazioParaNulo(v);
    return typeof t === "string" ? Number(t.replace(/\./g, "").replace(",", ".").replace(/[^\d.]/g, "")) : t;
  },
  z.number({ message: "Informe um valor em reais." }).min(0).max(10_000_000).nullable(),
);

const esquema = z
  .object({
    id: z.preprocess(vazioParaNulo, z.string().uuid().nullable()),
    titulo: z.string().trim().min(2, "Informe o título da vaga.").max(160, "Título muito longo."),
    cliente_id: z.preprocess(vazioParaNulo, z.string().uuid().nullable()),
    localizacao: z.string().trim().max(120).default(""),
    modelo_trabalho: z.enum(["remoto", "hibrido", "presencial"]),
    prioridade: z.enum(["alta", "media", "baixa"]),
    descricao: z.string().trim().max(8000, "Descrição muito longa.").default(""),
    criterios: z.string().default(""),
    salario_min: dinheiro,
    salario_max: dinheiro,
    responsavel_id: z.preprocess(vazioParaNulo, z.string().uuid().nullable()),
    gestor: z.string().default(""),
    gestor_nome: z.string().trim().max(120).default(""),
    acao: z.enum(["rascunho", "publicar", "salvar"]).default("salvar"),
  })
  .refine((d) => d.salario_min === null || d.salario_max === null || d.salario_min <= d.salario_max, {
    message: "O salário mínimo não pode ser maior que o máximo.",
    path: ["salario_min"],
  });

// Em que passo do formulário cada campo aparece, para levar a pessoa até o erro.
const PASSO: Record<string, number> = { titulo: 1, cliente_id: 1, localizacao: 1, modelo_trabalho: 1, prioridade: 1, descricao: 2, criterios: 2, salario_min: 2, salario_max: 2 };

export async function salvarVaga(_: EstadoVaga, form: FormData): Promise<EstadoVaga> {
  const s = await exigirPapel("admin", "recrutador");
  const d = esquema.safeParse(Object.fromEntries(form));
  if (!d.success) {
    const i = d.error.issues[0];
    return { erro: i.message, passo: PASSO[String(i.path[0])] ?? 3 };
  }
  const v = d.data;
  const criterios = v.criterios.split("\n").map((c) => c.trim().replace(/^[-•*]\s*/, "")).filter(Boolean).slice(0, 20);
  if (criterios.some((c) => c.length > 200)) return { erro: "Cada critério pode ter até 200 caracteres.", passo: 2 };

  const gestorEhMembro = z.string().uuid().safeParse(v.gestor).success;
  const linha = {
    empresa_id: s.atual.empresa_id,
    titulo: v.titulo,
    cliente_id: v.cliente_id,
    localizacao: v.localizacao,
    modelo_trabalho: v.modelo_trabalho,
    prioridade: v.prioridade,
    descricao: v.descricao,
    criterios,
    salario_min: v.salario_min,
    salario_max: v.salario_max,
    responsavel_id: v.responsavel_id,
    gestor_id: gestorEhMembro ? v.gestor : null,
    gestor_nome: !gestorEhMembro && v.gestor === "externo" ? v.gestor_nome || null : null,
  };
  if (v.gestor === "externo" && !v.gestor_nome) return { erro: "Informe o nome do gestor.", passo: 3 };

  const traduzir = (msg: string) =>
    /responsavel_invalido/.test(msg) ? "A pessoa responsável precisa ser recrutadora ou admin desta empresa."
    : /gestor_invalido/.test(msg) ? "O gestor escolhido não faz parte desta empresa."
    : /foreign key|violates/.test(msg) ? "O cliente escolhido não foi encontrado."
    : "Não foi possível salvar a vaga. Tente novamente.";

  if (v.id) {
    const { error } = await s.supabase.from("vagas").update(linha).eq("id", v.id).eq("empresa_id", s.atual.empresa_id);
    if (error) return { erro: traduzir(error.message), passo: 3 };
    revalidatePath("/vagas");
    redirect(`/vagas/${v.id}?salva=1`);
  }
  const status = v.acao === "rascunho" ? "rascunho" : "aberta";
  const { data, error } = await s.supabase.from("vagas").insert({ ...linha, status, criado_por: s.user.id }).select("id").single();
  if (error) return { erro: traduzir(error.message), passo: 3 };
  revalidatePath("/vagas");
  redirect(`/vagas/${data.id}?criada=${status}`);
}

const TRANSICOES: Record<string, string[]> = {
  rascunho: ["aberta", "arquivada"],
  aberta: ["pausada", "encerrada"],
  pausada: ["aberta", "encerrada"],
  encerrada: ["aberta", "arquivada"],
  arquivada: ["encerrada"],
};

export async function mudarStatusVaga(form: FormData) {
  const s = await exigirPapel("admin", "recrutador");
  const id = z.string().uuid().parse(form.get("id"));
  const para = z.enum(["aberta", "pausada", "encerrada", "arquivada"]).parse(form.get("status"));
  const { data: vaga } = await s.supabase.from("vagas").select("status").eq("id", id).eq("empresa_id", s.atual.empresa_id).single();
  if (!vaga || !TRANSICOES[vaga.status]?.includes(para)) throw new Error("Essa mudança de status não é permitida.");
  const { error } = await s.supabase.from("vagas").update({ status: para }).eq("id", id).eq("empresa_id", s.atual.empresa_id);
  if (error) throw new Error("Não foi possível mudar o status.");
  revalidatePath("/vagas");
  revalidatePath(`/vagas/${id}`);
}

// ---------- Etapas da vaga ----------
const etapaEsq = z.object({
  id: z.string().uuid().optional(),
  nome: z.string().trim().min(1, "Toda etapa precisa de um nome.").max(60, "Nome de etapa muito longo."),
  tipo: z.enum(["ativo", "contratado", "reprovado"]),
  prazo_retorno_dias: z.coerce.number().int().min(1, "Prazo mínimo de 1 dia.").max(60, "Prazo máximo de 60 dias."),
});

export async function salvarEtapasVaga(_: EstadoVaga, form: FormData): Promise<EstadoVaga> {
  const s = await exigirPapel("admin", "recrutador");
  const vagaId = z.string().uuid().safeParse(form.get("vaga_id"));
  if (!vagaId.success) return { erro: "Vaga inválida." };
  let etapas: z.infer<typeof etapaEsq>[];
  try {
    etapas = z.array(etapaEsq).min(3).parse(JSON.parse(String(form.get("etapas"))));
  } catch (e) {
    return { erro: e instanceof z.ZodError ? e.issues[0].message : "Dados inválidos." };
  }
  if (etapas.filter((e) => e.tipo === "contratado").length !== 1 || etapas.filter((e) => e.tipo === "reprovado").length !== 1)
    return { erro: "Mantenha uma etapa de contratação e uma de encerramento." };

  const eid = s.atual.empresa_id, vid = vagaId.data;
  const { data: atuais } = await s.supabase.from("etapas_vaga").select("id").eq("vaga_id", vid).eq("empresa_id", eid);
  if (!atuais) return { erro: "Vaga não encontrada." };
  const manter = new Set(etapas.map((e) => e.id).filter(Boolean));
  const remover = atuais.map((a) => a.id).filter((id) => !manter.has(id));
  if (remover.length) {
    const { count } = await s.supabase.from("candidaturas").select("*", { count: "exact", head: true }).in("etapa_id", remover);
    if (count) return { erro: "Uma das etapas removidas tem candidatos. Mova-os para outra etapa antes de remover." };
    const { error } = await s.supabase.from("etapas_vaga").delete().in("id", remover).eq("empresa_id", eid);
    if (error) return { erro: "Não foi possível remover a etapa." };
  }
  const ordenadas = [...etapas.filter((e) => e.tipo === "ativo"), ...etapas.filter((e) => e.tipo === "contratado"), ...etapas.filter((e) => e.tipo === "reprovado")];
  for (const [i, e] of ordenadas.entries()) {
    const linha = { empresa_id: eid, vaga_id: vid, nome: e.nome, tipo: e.tipo, prazo_retorno_dias: e.prazo_retorno_dias, ordem: i + 1 };
    const { error } = e.id
      ? await s.supabase.from("etapas_vaga").update(linha).eq("id", e.id).eq("empresa_id", eid)
      : await s.supabase.from("etapas_vaga").insert(linha);
    if (error) return { erro: "Não foi possível salvar as etapas." };
  }
  revalidatePath(`/vagas/${vid}`);
  return { ok: "Etapas da vaga salvas." };
}
