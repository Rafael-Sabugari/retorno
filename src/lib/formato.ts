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
