// Rótulos e formatação compartilhados (servidor e cliente).

export const STATUS_VAGA = {
  rascunho: { nome: "Rascunho", tom: "neutro" },
  aberta: { nome: "Aberta", tom: "ok" },
  pausada: { nome: "Pausada", tom: "atencao" },
  encerrada: { nome: "Encerrada", tom: "neutro" },
  arquivada: { nome: "Arquivada", tom: "neutro" },
} as const;
export type StatusVaga = keyof typeof STATUS_VAGA;

export const MODELO_TRABALHO = { remoto: "Remoto", hibrido: "Híbrido", presencial: "Presencial" } as const;
export type ModeloTrabalho = keyof typeof MODELO_TRABALHO;

export const PRIORIDADE = {
  alta: { nome: "Prioridade alta", tom: "atraso" },
  media: { nome: "Prioridade média", tom: "neutro" },
  baixa: { nome: "Prioridade baixa", tom: "neutro" },
} as const;
export type Prioridade = keyof typeof PRIORIDADE;

const FUSO = "America/Sao_Paulo";

export function dinheiro(v: number | string | null | undefined) {
  if (v === null || v === undefined || v === "") return null;
  return Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
}

export function faixaSalarial(min: number | string | null, max: number | string | null) {
  const a = dinheiro(min), b = dinheiro(max);
  if (a && b) return a === b ? a : `${a} a ${b}`;
  if (a) return `A partir de ${a}`;
  if (b) return `Até ${b}`;
  return null;
}

/** Dias inteiros entre a data e hoje (no fuso de São Paulo). */
export function diasDesde(iso: string, agora = new Date()) {
  const dia = (d: Date) => new Date(d.toLocaleString("en-US", { timeZone: FUSO })).setHours(0, 0, 0, 0);
  return Math.round((dia(agora) - dia(new Date(iso))) / 86_400_000);
}

export function haQuantoTempo(iso: string) {
  const d = diasDesde(iso);
  if (d <= 0) return "hoje";
  if (d === 1) return "ontem";
  if (d < 30) return `há ${d} dias`;
  const m = Math.floor(d / 30);
  return m === 1 ? "há 1 mês" : `há ${m} meses`;
}

export function dataCurta(iso: string) {
  return new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric", timeZone: FUSO }).replace(".", "");
}

export function dataHora(iso: string) {
  return new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZone: FUSO }).replace(".", "");
}

export function plural(n: number, um: string, varios: string) {
  return `${n} ${n === 1 ? um : varios}`;
}

export const STATUS_CANDIDATURA = {
  ativa: { nome: "Em processo", tom: "pri" },
  contratada: { nome: "Contratada(o)", tom: "ok" },
  reprovada: { nome: "Não seguiu", tom: "neutro" },
  desistiu: { nome: "Desistiu", tom: "neutro" },
} as const;
export type StatusCandidatura = keyof typeof STATUS_CANDIDATURA;

export const RECOMENDACAO = {
  avancar: { nome: "Avançar", tom: "ok" },
  seguir_avaliando: { nome: "Seguir avaliando", tom: "atencao" },
  nao_avancar: { nome: "Não avançar", tom: "atraso" },
} as const;

export const BASE_LEGAL = {
  consentimento: "Consentimento (a pessoa se candidatou ou autorizou)",
  legitimo_interesse: "Legítimo interesse (ex.: indicação, busca ativa)",
  execucao_contrato: "Procedimentos preliminares de contrato",
} as const;

export const ORIGENS = ["manual", "indicacao", "linkedin", "site", "importacao", "outro"] as const;
export const ORIGEM: Record<string, string> = {
  manual: "Cadastro manual", indicacao: "Indicação", linkedin: "LinkedIn", site: "Site / formulário", importacao: "Importação", outro: "Outra origem",
};

/** Dias que o candidato está na etapa atual e se passou do prazo de retorno dela. */
export function situacaoEtapa(desde: string, prazo: number) {
  const dias = diasDesde(desde);
  return { dias, atrasado: dias > prazo, perto: dias === prazo };
}
