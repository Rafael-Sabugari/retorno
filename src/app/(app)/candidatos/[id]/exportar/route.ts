import { exigirPapel } from "@/lib/sessao";

/** Exporta tudo o que a empresa guarda sobre o candidato (direito de acesso, LGPD). */
export async function GET(_: Request, { params }: RouteContext<"/candidatos/[id]/exportar">) {
  const s = await exigirPapel("admin", "recrutador");
  const { id } = await params;
  const { data: cand } = await s.supabase.from("candidatos")
    .select("id, nome, email, telefone, linkedin, cidade, origem, criado_em, anonimizado_em, consentimentos(base_legal, texto_versao, concedido_em, revogado_em)")
    .eq("id", id).eq("empresa_id", s.atual.empresa_id).maybeSingle();
  if (!cand) return new Response("Não encontrado", { status: 404 });
  const { data: cts } = await s.supabase.from("candidaturas")
    .select("id, status, motivo_saida, criado_em, etapa_desde, vagas(titulo), etapas_vaga(nome), mensagens(canal, assunto, texto, estado, criado_em, confirmada_em), feedbacks(recomendacao, texto, criado_em), notas(texto, criado_em), compromissos_resposta(prometido_para, comunicado_em, status, motivo_remarcacao, criado_em)")
    .eq("candidato_id", id).eq("empresa_id", s.atual.empresa_id);
  const corpo = {
    exportado_em: new Date().toISOString(),
    empresa: s.atual.empresa_nome,
    aviso: "Dados pessoais mantidos pela empresa sobre o titular, conforme a LGPD (art. 18).",
    candidato: cand,
    participacoes: cts ?? [],
  };
  const nome = (cand.nome || "candidato").normalize("NFD").replace(/[^\w]+/g, "-").toLowerCase();
  return new Response(JSON.stringify(corpo, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="dados-${nome}.json"`,
      "cache-control": "no-store",
    },
  });
}
