// Leitura de planilhas CSV exportadas por Excel, Google Sheets, LinkedIn etc.

/** Converte texto CSV em linhas. Detecta separador (; , ou tab) e respeita aspas. */
export function lerCsv(texto: string): string[][] {
  const t = texto.replace(/^\uFEFF/, "");
  const primeira = t.slice(0, t.search(/\r?\n/) >>> 0 || t.length);
  const contar = (c: string) => primeira.split(c).length - 1;
  const sep = [";", ",", "\t"].sort((a, b) => contar(b) - contar(a))[0];

  const linhas: string[][] = [];
  let linha: string[] = [], campo = "", aspas = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (aspas) {
      if (ch === '"' && t[i + 1] === '"') { campo += '"'; i++; }
      else if (ch === '"') aspas = false;
      else campo += ch;
    } else if (ch === '"' && campo === "") aspas = true;
    else if (ch === sep) { linha.push(campo); campo = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && t[i + 1] === "\n") i++;
      linha.push(campo); campo = "";
      if (linha.some((c) => c.trim() !== "")) linhas.push(linha);
      linha = [];
    } else campo += ch;
  }
  linha.push(campo);
  if (linha.some((c) => c.trim() !== "")) linhas.push(linha);
  return linhas.map((l) => l.map((c) => c.trim()));
}

export const CAMPOS = ["nome", "sobrenome", "email", "telefone", "linkedin", "cidade"] as const;
export type CampoCsv = (typeof CAMPOS)[number];

const PISTAS: Record<CampoCsv, RegExp> = {
  nome: /^(nome( completo)?|name|full ?name|candidato|candidata)$/i,
  sobrenome: /^(sobrenome|ultimo nome|last ?name|surname)$/i,
  email: /e-?mail/i,
  telefone: /(telefone|celular|whats|fone|phone|tel\.?$)/i,
  linkedin: /linkedin|perfil/i,
  cidade: /(cidade|city|localiza|munic)/i,
};

const sem = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();

/** Para cada campo do Retorno, o índice da coluna correspondente (ou -1). */
export function adivinharColunas(cabecalho: string[]): Record<CampoCsv, number> {
  const r = {} as Record<CampoCsv, number>;
  const usados = new Set<number>();
  for (const c of CAMPOS) {
    const i = cabecalho.findIndex((h, j) => !usados.has(j) && PISTAS[c].test(sem(h)));
    r[c] = i;
    if (i >= 0) usados.add(i);
  }
  // Sem cabeçalho reconhecível de nome: tenta "primeiro nome" + algo, ou a primeira coluna.
  if (r.nome < 0) r.nome = cabecalho.findIndex((h, j) => !usados.has(j) && /nome|name/i.test(sem(h)));
  return r;
}

/** O cabeçalho parece mesmo um cabeçalho (e não a primeira pessoa)? */
export function pareceCabecalho(linha: string[]) {
  return linha.some((c) => Object.values(PISTAS).some((p) => p.test(sem(c)))) && !linha.some((c) => /@/.test(c));
}

export const emailValido = (e: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e);

/** Decodifica o arquivo: UTF-8 e, se vier com caracteres quebrados, Windows-1252 (Excel antigo). */
export function decodificar(buf: ArrayBuffer) {
  const utf8 = new TextDecoder("utf-8").decode(buf);
  return utf8.includes("\uFFFD") ? new TextDecoder("windows-1252").decode(buf) : utf8;
}
