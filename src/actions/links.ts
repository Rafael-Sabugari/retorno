"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigirPapel } from "@/lib/sessao";
import { env } from "@/lib/env";
import { gerarToken, hashToken } from "@/lib/token";
import { cifrar, decifrar } from "@/lib/cifra";
import { linkWhatsapp } from "@/lib/modelos";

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
    empresa_id: eid, tipo, ...alvo, rotulo, token_hash: await hashToken(token), token_cifrado: await cifrar(token),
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

const urlCandidato = (token: string) => `${env.siteUrl()}/acompanhar/${token}`;

/**
 * Monta o aviso pelo WhatsApp com o link pessoal do candidato, sem mostrar o link na tela.
 * Se ainda não houver link (ou for antigo, sem cópia cifrada), cria um novo.
 */
export async function avisoWhatsapp(candidaturaId: string): Promise<{ url?: string; erro?: string; novo?: boolean }> {
  const s = await exigirPapel("admin", "recrutador");
  const id = z.string().uuid().parse(candidaturaId);
  const { data: ct } = await s.supabase.from("candidaturas").select("id, candidatos(nome, telefone), vagas(titulo)").eq("id", id).eq("empresa_id", s.atual.empresa_id).maybeSingle();
  if (!ct) return { erro: "Candidatura não encontrada." };
  const cand = ct.candidatos as unknown as { nome: string; telefone: string | null };
  const vaga = (ct.vagas as unknown as { titulo: string }).titulo;
  if (!cand.telefone) return { erro: "Cadastre o telefone do candidato para avisar pelo WhatsApp." };
  const { data: ativo } = await s.supabase.from("acessos_externos").select("token_cifrado").eq("candidatura_id", id).eq("tipo", "candidato")
    .is("revogado_em", null).gt("expira_em", new Date().toISOString()).order("criado_em", { ascending: false }).limit(1).maybeSingle();
  let link: string;
  let novo = false;
  try {
    link = ativo?.token_cifrado ? urlCandidato(await decifrar(ativo.token_cifrado)) : (novo = true, await criar("candidato", { candidatura_id: id }));
  } catch {
    return { erro: "Não foi possível montar o link. Tente gerar um novo link de acompanhamento." };
  }
  const texto = `Olá, ${cand.nome.split(" ")[0]}! Você tem uma nova mensagem sobre o processo para ${vaga}. Leia e responda pela sua página pessoal (não compartilhe este link): ${link}`;
  revalidatePath(`/candidaturas/${id}`);
  return { url: linkWhatsapp(cand.telefone, texto), novo };
}
