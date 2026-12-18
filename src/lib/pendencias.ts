import "server-only";
import { sessao } from "@/lib/sessao";
import { pessoasDaEmpresa } from "@/lib/dados";
import type { Pendencia } from "@/components/app/Pendencias";
import type { Aguardando } from "@/lib/formato";

type Filtro = { candidatura_id?: string; vaga_id?: string; abertas?: boolean };

/** Pendências abertas, com nomes e link para onde estão. */
export async function carregarPendencias(f: Filtro = {}): Promise<(Pendencia & { responsavel_id: string | null; vaga_resp: string | null })[]> {
  const s = await sessao();
  let q = s.supabase
    .from("pendencias")
    .select("id, aguardando, motivo, proxima_acao, prazo, criado_em, responsavel_id, candidatura_id, vaga_id, vagas(titulo, responsavel_id), candidaturas(candidatos(nome))")
    .eq("empresa_id", s.atual.empresa_id)
    .eq("status", "aberta")
    .order("prazo", { ascending: true, nullsFirst: false })
    .order("criado_em", { ascending: true })
    .limit(300);
  if (f.candidatura_id) q = q.eq("candidatura_id", f.candidatura_id);
  if (f.vaga_id) q = q.eq("vaga_id", f.vaga_id).is("candidatura_id", null);
  const [{ data }, pessoas] = await Promise.all([q, pessoasDaEmpresa()]);
  const nome = new Map(pessoas.map((p) => [p.id, p.nome]));
  return (data ?? []).map((p) => {
    const vaga = p.vagas as unknown as { titulo: string; responsavel_id: string | null } | null;
    const cand = (p.candidaturas as unknown as { candidatos: { nome: string } | null } | null)?.candidatos?.nome;
    return {
      id: p.id, aguardando: p.aguardando as Aguardando, motivo: p.motivo, proxima_acao: p.proxima_acao, prazo: p.prazo, criado_em: p.criado_em,
      responsavel_id: p.responsavel_id, vaga_resp: vaga?.responsavel_id ?? null,
      responsavel_nome: p.responsavel_id ? nome.get(p.responsavel_id) ?? null : null,
      contexto: p.candidatura_id
        ? { href: `/candidaturas/${p.candidatura_id}`, rotulo: `${cand ?? "Candidato"} · ${vaga?.titulo ?? ""}` }
        : p.vaga_id ? { href: `/vagas/${p.vaga_id}`, rotulo: `Vaga ${vaga?.titulo ?? ""}` } : null,
    };
  });
}
