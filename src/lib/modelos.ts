// Variáveis dos modelos de mensagem. Usado no servidor e no navegador.

export const VARIAVEIS = [
  { chave: "nome", descricao: "Primeiro nome do candidato" },
  { chave: "nome_completo", descricao: "Nome completo do candidato" },
  { chave: "vaga", descricao: "Título da vaga" },
  { chave: "etapa", descricao: "Etapa atual" },
  { chave: "prazo", descricao: "Data do próximo retorno combinado" },
  { chave: "empresa", descricao: "Empresa contratante (cliente) ou a sua" },
  { chave: "recrutadora", descricao: "Seu nome" },
] as const;

export type Valores = Partial<Record<(typeof VARIAVEIS)[number]["chave"], string>>;

/** Troca {variavel} pelo valor. Variáveis sem valor ficam visíveis para a pessoa completar. */
export function preencher(texto: string, valores: Valores) {
  return texto.replace(/\{(\w+)\}/g, (m, k: string) => (valores as Record<string, string | undefined>)[k] || m);
}

/** Variáveis que ficaram sem valor no texto final. */
export function faltando(texto: string) {
  return [...new Set([...texto.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))];
}

/** Telefone brasileiro → link do WhatsApp com texto (a pessoa envia pelo próprio WhatsApp). */
export function linkWhatsapp(telefone: string | null, texto: string) {
  let n = (telefone ?? "").replace(/\D/g, "");
  if (n.length === 10 || n.length === 11) n = "55" + n;
  const base = n.length >= 12 ? `https://wa.me/${n}` : "https://wa.me/";
  return `${base}?text=${encodeURIComponent(texto)}`;
}

export function linkEmail(email: string | null, assunto: string, texto: string) {
  return `mailto:${encodeURIComponent(email ?? "")}?subject=${encodeURIComponent(assunto)}&body=${encodeURIComponent(texto)}`;
}

export const CANAIS = {
  whatsapp: "WhatsApp",
  email: "E-mail",
  telefone: "Ligação",
  linkedin: "LinkedIn",
  pessoalmente: "Pessoalmente",
  outro: "Outro",
  portal: "Conversa no Retorno",
} as const;
export type Canal = keyof typeof CANAIS;

export const ESTADO_MENSAGEM = {
  preparada: { nome: "Preparada", tom: "neutro" },
  copiada: { nome: "Texto copiado", tom: "atencao" },
  aberta: { nome: "Aberta no app", tom: "atencao" },
  enviada: { nome: "Enviada", tom: "ok" },
  descartada: { nome: "Descartada", tom: "neutro" },
} as const;
