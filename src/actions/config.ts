"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigirPapel } from "@/lib/sessao";
import { supabaseAdmin } from "@/lib/supabase/server";
import { env } from "@/lib/env";
import type { Estado } from "./auth";

const papel = z.enum(["admin", "recrutador", "gestor"]);

export async function salvarEmpresa(_: Estado, form: FormData): Promise<Estado> {
  const s = await exigirPapel("admin");
  const d = z
    .object({ nome: z.string().trim().min(2, "Informe o nome da empresa.").max(120), retencao_meses: z.coerce.number().int().min(1).max(120) })
    .safeParse(Object.fromEntries(form));
  const modo_consultoria = form.get("modo_consultoria") === "on";
  if (!d.success) return { erro: d.error.issues[0].message };
  const { error } = await s.supabase.from("empresas").update({ ...d.data, modo_consultoria }).eq("id", s.atual.empresa_id);
  if (error) return { erro: "Não foi possível salvar. Tente novamente." };
  revalidatePath("/", "layout");
  return { ok: "Alterações salvas." };
}

export async function convidar(_: Estado, form: FormData): Promise<Estado> {
  const s = await exigirPapel("admin");
  const d = z.object({ email: z.string().trim().toLowerCase().email("Informe um e-mail válido."), papel }).safeParse(Object.fromEntries(form));
  if (!d.success) return { erro: d.error.issues[0].message };
  if (d.data.email === s.email.toLowerCase()) return { erro: "Você já faz parte desta empresa." };

  const { data: convite, error } = await s.supabase
    .from("convites")
    .insert({ empresa_id: s.atual.empresa_id, email: d.data.email, papel: d.data.papel, convidado_por: s.user.id })
    .select("token")
    .single();
  if (error) return { erro: error.code === "23505" ? "Já existe um convite pendente para este e-mail." : "Não foi possível criar o convite." };

  // Envia o e-mail de convite pelo Supabase Auth. Se a pessoa já tem conta, ela verá o convite ao entrar.
  const { error: erroEmail } = await supabaseAdmin().auth.admin.inviteUserByEmail(d.data.email, {
    redirectTo: `${env.siteUrl()}/auth/confirmar?proximo=/redefinir-senha`,
    data: { convite: convite.token, empresa: s.atual.empresa_nome },
  });
  revalidatePath("/configuracoes/usuarios");
  if (erroEmail && /already|registered|exists/i.test(erroEmail.message))
    return { ok: `${d.data.email} já tem conta no Retorno. O convite aparece para essa pessoa na próxima vez que ela entrar.` };
  if (erroEmail) return { ok: `Convite criado, mas o e-mail não pôde ser enviado agora (${erroEmail.message}). A pessoa pode criar conta com ${d.data.email} e o convite aparecerá.` };
  return { ok: `Convite enviado para ${d.data.email}.` };
}

export async function cancelarConvite(form: FormData) {
  const s = await exigirPapel("admin");
  await s.supabase.from("convites").update({ cancelado_em: new Date().toISOString() }).eq("id", String(form.get("id"))).eq("empresa_id", s.atual.empresa_id);
  revalidatePath("/configuracoes/usuarios");
}

export async function mudarPapel(form: FormData) {
  const s = await exigirPapel("admin");
  const novo = papel.parse(form.get("papel"));
  const { error } = await s.supabase.from("membros").update({ papel: novo }).eq("empresa_id", s.atual.empresa_id).eq("usuario_id", String(form.get("usuario_id")));
  revalidatePath("/configuracoes/usuarios");
  if (error) throw new Error(/ultimo_admin/.test(error.message) ? "A empresa precisa ter pelo menos um admin." : "Não foi possível alterar o papel.");
}

export async function removerMembro(form: FormData) {
  const s = await exigirPapel("admin");
  const { error } = await s.supabase.from("membros").delete().eq("empresa_id", s.atual.empresa_id).eq("usuario_id", String(form.get("usuario_id")));
  revalidatePath("/configuracoes/usuarios");
  if (error) throw new Error(/ultimo_admin/.test(error.message) ? "A empresa precisa ter pelo menos um admin." : "Não foi possível remover.");
}

// ---------- Etapas ----------
type EtapaForm = { id?: string; nome: string; tipo: "ativo" | "contratado" | "reprovado"; prazo_retorno_dias: number };

export async function salvarEtapas(_: Estado, form: FormData): Promise<Estado> {
  const s = await exigirPapel("admin");
  let etapas: EtapaForm[];
  try {
    etapas = z
      .array(z.object({
        id: z.string().uuid().optional(),
        nome: z.string().trim().min(1, "Toda etapa precisa de um nome.").max(60),
        tipo: z.enum(["ativo", "contratado", "reprovado"]),
        prazo_retorno_dias: z.coerce.number().int().min(1, "Prazo mínimo de 1 dia.").max(60, "Prazo máximo de 60 dias."),
      }))
      .min(3)
      .parse(JSON.parse(String(form.get("etapas"))));
  } catch (e) {
    return { erro: e instanceof z.ZodError ? e.issues[0].message : "Dados inválidos." };
  }
  if (etapas.filter((e) => e.tipo === "contratado").length !== 1 || etapas.filter((e) => e.tipo === "reprovado").length !== 1)
    return { erro: "Mantenha uma etapa de contratação e uma de encerramento." };

  const eid = s.atual.empresa_id;
  const { data: atuais } = await s.supabase.from("etapas_modelo").select("id").eq("empresa_id", eid);
  const manter = new Set(etapas.map((e) => e.id).filter(Boolean));
  const remover = (atuais ?? []).map((a) => a.id).filter((id) => !manter.has(id));
  if (remover.length) await s.supabase.from("etapas_modelo").delete().in("id", remover).eq("empresa_id", eid);
  // Ativas primeiro (na ordem escolhida), depois contratado e encerramento.
  const ordenadas = [...etapas.filter((e) => e.tipo === "ativo"), ...etapas.filter((e) => e.tipo === "contratado"), ...etapas.filter((e) => e.tipo === "reprovado")];
  for (const [i, e] of ordenadas.entries()) {
    const linha = { empresa_id: eid, nome: e.nome, tipo: e.tipo, prazo_retorno_dias: e.prazo_retorno_dias, ordem: i + 1 };
    const { error } = e.id
      ? await s.supabase.from("etapas_modelo").update(linha).eq("id", e.id).eq("empresa_id", eid)
      : await s.supabase.from("etapas_modelo").insert(linha);
    if (error) return { erro: "Não foi possível salvar as etapas." };
  }
  revalidatePath("/configuracoes/etapas");
  return { ok: "Etapas salvas. Elas valem para as próximas vagas criadas." };
}
