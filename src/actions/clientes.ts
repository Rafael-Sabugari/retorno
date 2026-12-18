"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigirPapel } from "@/lib/sessao";
import type { Estado } from "./auth";

const esquema = z.object({
  id: z.preprocess((v) => (v === "" ? null : v), z.string().uuid().nullable()),
  nome: z.string().trim().min(1, "Informe o nome do cliente.").max(160, "Nome muito longo."),
  contato_nome: z.string().trim().max(120).default(""),
  contato_email: z.union([z.literal(""), z.string().trim().toLowerCase().email("E-mail do contato inválido.")]).default(""),
});

export async function salvarCliente(_: Estado, form: FormData): Promise<Estado> {
  const s = await exigirPapel("admin", "recrutador");
  const d = esquema.safeParse(Object.fromEntries(form));
  if (!d.success) return { erro: d.error.issues[0].message };
  const { id, ...resto } = d.data;
  const linha = { ...resto, contato_nome: resto.contato_nome || null, contato_email: resto.contato_email || null, empresa_id: s.atual.empresa_id };
  const { error } = id
    ? await s.supabase.from("clientes").update(linha).eq("id", id).eq("empresa_id", s.atual.empresa_id)
    : await s.supabase.from("clientes").insert(linha);
  if (error) return { erro: error.code === "23505" ? "Já existe um cliente com esse nome." : "Não foi possível salvar o cliente." };
  revalidatePath("/clientes");
  if (id) revalidatePath(`/clientes/${id}`);
  return { ok: id ? "Cliente atualizado." : `Cliente ${resto.nome} cadastrado.` };
}

export async function alternarCliente(form: FormData) {
  const s = await exigirPapel("admin", "recrutador");
  const id = z.string().uuid().parse(form.get("id"));
  const ativo = form.get("ativo") === "true";
  const { error } = await s.supabase.from("clientes").update({ ativo }).eq("id", id).eq("empresa_id", s.atual.empresa_id);
  if (error) throw new Error("Não foi possível atualizar o cliente.");
  revalidatePath("/clientes");
  revalidatePath(`/clientes/${id}`);
}
