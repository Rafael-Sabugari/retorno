"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigirPapel } from "@/lib/sessao";
import { env } from "@/lib/env";
import { gerarToken, hashToken } from "@/lib/token";

const DIAS = 180;

async function criar(tipo: "candidato" | "cliente", alvo: { candidatura_id?: string; vaga_id?: string }, rotulo = "") {
  const s = await exigirPapel("admin", "recrutador");
  const eid = s.atual.empresa_id;
  // Um link ativo por vez: gerar um novo desliga o anterior.
  let antigos = s.supabase.from("acessos_externos").update({ revogado_em: new Date().toISOString() }).eq("empresa_id", eid).eq("tipo", tipo).is("revogado_em", null);
  antigos = alvo.candidatura_id ? antigos.eq("candidatura_id", alvo.candidatura_id) : antigos.eq("vaga_id", alvo.vaga_id!);
  await antigos;
  const token = gerarToken();
  const { error } = await s.supabase.from("acessos_externos").insert({
    empresa_id: eid, tipo, ...alvo, rotulo, token_hash: await hashToken(token),
    expira_em: new Date(Date.now() + DIAS * 86_400_000).toISOString(), criado_por: s.user.id,
  });
  if (error) throw new Error("Não foi possível gerar o link.");
  return `${env.siteUrl()}/${tipo === "candidato" ? "acompanhar" : "cliente"}/${token}`;
}

export async function criarLinkCandidato(candidaturaId: string, _rotulo = "") {
  void _rotulo;
  const id = z.string().uuid().parse(candidaturaId);
  const url = await criar("candidato", { candidatura_id: id });
  revalidatePath(`/candidaturas/${id}`);
  return url;
}

export async function criarLinkCliente(vagaId: string, rotulo: string) {
  const id = z.string().uuid().parse(vagaId);
  const url = await criar("cliente", { vaga_id: id }, z.string().trim().max(80).parse(rotulo));
  revalidatePath(`/vagas/${id}`);
  return url;
}

export async function revogarLink(id: string) {
  const s = await exigirPapel("admin", "recrutador");
  const { data, error } = await s.supabase.from("acessos_externos").update({ revogado_em: new Date().toISOString() })
    .eq("id", z.string().uuid().parse(id)).eq("empresa_id", s.atual.empresa_id).select("candidatura_id, vaga_id");
  if (error || !data?.length) throw new Error("Não foi possível desativar o link.");
  if (data[0].candidatura_id) revalidatePath(`/candidaturas/${data[0].candidatura_id}`);
  if (data[0].vaga_id) revalidatePath(`/vagas/${data[0].vaga_id}`);
}
