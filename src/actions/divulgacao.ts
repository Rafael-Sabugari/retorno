"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigirPapel } from "@/lib/sessao";

function slugDe(titulo: string) {
  const base = titulo.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "vaga";
  const sufixo = Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => (b % 36).toString(36)).join("");
  return `${base}-${sufixo}`;
}

/** Liga/desliga a página pública da vaga e o que ela mostra. */
export async function configurarDivulgacao(vagaId: string, opcoes: { publica: boolean; mostrar_salario: boolean; mostrar_cliente: boolean }) {
  const s = await exigirPapel("admin", "recrutador");
  const id = z.string().uuid().parse(vagaId);
  const o = z.object({ publica: z.boolean(), mostrar_salario: z.boolean(), mostrar_cliente: z.boolean() }).parse(opcoes);
  const { data: v } = await s.supabase.from("vagas").select("titulo, slug, status").eq("id", id).eq("empresa_id", s.atual.empresa_id).single();
  if (!v) throw new Error("Vaga não encontrada.");
  if (o.publica && v.status !== "aberta") throw new Error("Abra a vaga antes de publicá-la.");
  const { error } = await s.supabase.from("vagas").update({ ...o, slug: v.slug ?? slugDe(v.titulo) }).eq("id", id).eq("empresa_id", s.atual.empresa_id);
  if (error) throw new Error("Não foi possível salvar a divulgação.");
  revalidatePath(`/vagas/${id}`);
}
