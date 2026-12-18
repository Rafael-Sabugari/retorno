"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { supabaseServidor } from "@/lib/supabase/server";
import { COOKIE_EMPRESA, sessao } from "@/lib/sessao";
import type { Estado } from "./auth";

const UM_ANO = 60 * 60 * 24 * 365;

async function escolherEmpresa(id: string) {
  (await cookies()).set(COOKIE_EMPRESA, id, { httpOnly: true, sameSite: "lax", secure: true, path: "/", maxAge: UM_ANO });
}

export async function criarWorkspace(_: Estado, form: FormData): Promise<Estado> {
  const dados = z
    .object({ empresa: z.string().trim().min(2, "Informe o nome da empresa.").max(120), nome: z.string().trim().min(2, "Informe seu nome.").max(120) })
    .safeParse(Object.fromEntries(form));
  if (!dados.success) return { erro: dados.error.issues[0].message };
  const supabase = await supabaseServidor();
  const { data, error } = await supabase.rpc("criar_workspace", { p_nome_empresa: dados.data.empresa, p_nome_usuario: dados.data.nome });
  if (error || !data) return { erro: "Não foi possível criar o workspace. Tente novamente." };
  await escolherEmpresa(data as string);
  redirect("/inicio?bem_vindo=1");
}

export async function aceitarConvite(form: FormData) {
  const token = String(form.get("token") ?? "");
  const supabase = await supabaseServidor();
  const { data, error } = await supabase.rpc("aceitar_convite", { p_token: token });
  if (error || !data) redirect(`/primeiro-acesso?erro=${encodeURIComponent(error?.message ?? "convite_invalido")}`);
  await escolherEmpresa(data as string);
  redirect("/inicio?convite=aceito");
}

export async function trocarEmpresa(form: FormData) {
  const id = String(form.get("empresa_id") ?? "");
  const s = await sessao();
  if (s.vinculos.some((v) => v.empresa_id === id)) await escolherEmpresa(id);
  revalidatePath("/", "layout");
  redirect("/inicio");
}
