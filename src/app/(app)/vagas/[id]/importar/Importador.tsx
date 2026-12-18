"use client";
import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { importarCandidatos, type ResultadoImportacao } from "@/actions/candidatos";
import { adivinharColunas, CAMPOS, decodificar, emailValido, lerCsv, pareceCabecalho, type CampoCsv } from "@/lib/csv";
import { Aviso, Botao, Cartao, Etiqueta, Selecao, Texto } from "@/components/ui";
import { BASE_LEGAL } from "@/lib/formato";

const ROTULO: Record<CampoCsv, string> = { nome: "Nome", sobrenome: "Sobrenome (junta ao nome)", email: "E-mail", telefone: "Telefone", linkedin: "LinkedIn", cidade: "Cidade" };
const LIMITE = 500;

export function Importador({ vagaId, vagaTitulo }: { vagaId: string; vagaTitulo: string }) {
  const [linhas, setLinhas] = useState<string[][]>([]);
  const [arquivo, setArquivo] = useState("");
  const [temCabecalho, setTemCabecalho] = useState(true);
  const [mapa, setMapa] = useState<Record<CampoCsv, number> | null>(null);
  const [base, setBase] = useState("consentimento");
  const [erro, setErro] = useState("");
  const [resultado, setResultado] = useState<ResultadoImportacao | null>(null);
  const [pendente, iniciar] = useTransition();

  const carregar = (texto: string, nome: string) => {
    setErro(""); setResultado(null);
    const l = lerCsv(texto);
    if (l.length === 0) { setErro("Não encontramos linhas nesse arquivo."); return; }
    const cab = pareceCabecalho(l[0]);
    setLinhas(l); setArquivo(nome); setTemCabecalho(cab);
    setMapa(cab ? adivinharColunas(l[0]) : { nome: 0, sobrenome: -1, email: l[0].findIndex((c) => c.includes("@")), telefone: -1, linkedin: -1, cidade: -1 });
  };

  const colunas = linhas[0]?.map((c, i) => (temCabecalho ? c || `Coluna ${i + 1}` : `Coluna ${i + 1} (ex.: ${c.slice(0, 24)})`)) ?? [];
  const dados = useMemo(() => (temCabecalho ? linhas.slice(1) : linhas), [linhas, temCabecalho]);

  const analise = useMemo(() => {
    if (!mapa) return null;
    const pegar = (l: string[], c: CampoCsv) => (mapa[c] >= 0 ? l[mapa[c]] ?? "" : "");
    const vistos = new Set<string>();
    return dados.map((l) => {
      const nome = [pegar(l, "nome"), pegar(l, "sobrenome")].filter(Boolean).join(" ").trim();
      const email = pegar(l, "email").toLowerCase();
      const problema = !nome ? "Sem nome" : email && !emailValido(email) ? "E-mail inválido" : email && vistos.has(email) ? "Repetido no arquivo" : "";
      if (email) vistos.add(email);
      return { nome, email, telefone: pegar(l, "telefone"), linkedin: pegar(l, "linkedin"), cidade: pegar(l, "cidade"), problema };
    });
  }, [dados, mapa]);

  const validas = analise?.filter((a) => !a.problema) ?? [];
  const comProblema = (analise?.length ?? 0) - validas.length;

  const importar = () => {
    setErro("");
    iniciar(async () => {
      const r = await importarCandidatos(vagaId, validas.map((v) => ({ nome: v.nome, email: v.email, telefone: v.telefone, linkedin: v.linkedin, cidade: v.cidade })), base);
      if (r.erro) setErro(r.erro); else { setResultado(r); setLinhas([]); setMapa(null); }
    });
  };

  if (resultado)
    return (
      <Cartao className="grid gap-3 p-6">
        <h2 className="text-[17px] font-bold">Importação concluída</h2>
        <ul className="grid gap-1 text-[14px]">
          <li><strong>{resultado.vinculados}</strong> adicionados à vaga {vagaTitulo}</li>
          <li><strong>{resultado.criados}</strong> candidatos novos cadastrados</li>
          {!!resultado.existentes && <li><strong>{resultado.existentes}</strong> já existiam (mesmo e-mail) e foram reaproveitados</li>}
          {!!resultado.ja_na_vaga && <li><strong>{resultado.ja_na_vaga}</strong> já estavam nesta vaga e foram ignorados</li>}
          {!!resultado.invalidos && <li><strong>{resultado.invalidos}</strong> linhas inválidas ignoradas</li>}
        </ul>
        <div className="flex gap-2">
          <Link href={`/vagas/${vagaId}`} className="inline-flex min-h-10 items-center rounded-lg bg-pri px-4 text-[13.5px] font-semibold text-white">Ver candidatos da vaga</Link>
          <Botao onClick={() => setResultado(null)}>Importar outro arquivo</Botao>
        </div>
      </Cartao>
    );

  return (
    <div className="grid gap-4">
      <Cartao className="grid gap-4 p-6">
        <div>
          <h2 className="text-[17px] font-bold">1. Escolha a planilha</h2>
          <p className="mt-0.5 text-[13px] text-suave">Arquivo CSV (no Excel ou Google Sheets: Arquivo → Salvar como / Baixar → CSV). Até {LIMITE} pessoas por vez.</p>
        </div>
        <label className="flex min-h-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-linha p-4 text-center hover:border-pri hover:bg-pri-claro/40 focus-within:border-pri">
          <span className="font-semibold text-pri">{arquivo ? `Arquivo: ${arquivo}` : "Clique para escolher o arquivo .csv"}</span>
          <span className="text-[12.5px] text-suave">Colunas reconhecidas: nome, e-mail, telefone, LinkedIn, cidade</span>
          <input type="file" accept=".csv,text/csv,text/plain" className="sr-only"
            onChange={async (e) => { const f = e.target.files?.[0]; if (f) carregar(decodificar(await f.arrayBuffer()), f.name); }} />
        </label>
        <details>
          <summary className="cursor-pointer text-[13px] font-semibold text-pri">Ou cole o conteúdo aqui</summary>
          <Texto className="mt-2 font-mono text-[13px]" rows={5} placeholder={"nome;email;telefone\nAna Souza;ana@email.com;11 99999-0000"}
            onBlur={(e) => e.target.value.trim() && carregar(e.target.value, "texto colado")} />
        </details>
      </Cartao>

      {mapa && (
        <Cartao className="grid gap-4 p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-[17px] font-bold">2. Confira as colunas</h2>
              <p className="mt-0.5 text-[13px] text-suave">Ajuste se alguma coluna foi reconhecida errado.</p>
            </div>
            <label className="flex items-center gap-2 text-[13.5px]">
              <input type="checkbox" checked={temCabecalho} onChange={(e) => setTemCabecalho(e.target.checked)} className="h-4 w-4" />
              A primeira linha é o cabeçalho
            </label>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            {CAMPOS.map((c) => (
              <label key={c} className="grid gap-1 text-[13px] font-semibold">
                {ROTULO[c]}{c === "nome" && <span className="sr-only"> (obrigatório)</span>}
                <Selecao value={mapa[c]} onChange={(e) => setMapa({ ...mapa, [c]: Number(e.target.value) })}>
                  <option value={-1}>{c === "nome" ? "Escolha a coluna…" : "Não importar"}</option>
                  {colunas.map((nome, i) => <option key={i} value={i}>{nome}</option>)}
                </Selecao>
              </label>
            ))}
          </div>
        </Cartao>
      )}

      {analise && (
        <Cartao>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-linha px-6 py-4">
            <h2 className="text-[17px] font-bold">3. Pré-visualização</h2>
            <div className="flex flex-wrap gap-1.5">
              <Etiqueta tom="ok">{validas.length} prontas</Etiqueta>
              {comProblema > 0 && <Etiqueta tom="atencao">{comProblema} com problema (serão ignoradas)</Etiqueta>}
            </div>
          </div>
          <div className="max-h-[420px] overflow-auto">
            <table className="w-full text-left text-[13px]">
              <thead className="sticky top-0 bg-claro text-[12px] uppercase tracking-wide text-suave">
                <tr><th className="px-4 py-2">Nome</th><th className="px-4 py-2">E-mail</th><th className="px-4 py-2">Telefone</th><th className="px-4 py-2">Cidade</th><th className="px-4 py-2">Situação</th></tr>
              </thead>
              <tbody className="divide-y divide-linha">
                {analise.slice(0, 100).map((a, i) => (
                  <tr key={i} className={a.problema ? "bg-atencao-claro/50" : ""}>
                    <td className="px-4 py-2 font-medium">{a.nome || "—"}</td>
                    <td className="px-4 py-2">{a.email || "—"}</td>
                    <td className="px-4 py-2">{a.telefone || "—"}</td>
                    <td className="px-4 py-2">{a.cidade || "—"}</td>
                    <td className="px-4 py-2">{a.problema ? <span className="font-semibold text-atencao">{a.problema}</span> : <span className="text-ok">Pronta</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {analise.length > 100 && <p className="px-4 py-3 text-[12.5px] text-suave">Mostrando as primeiras 100 de {analise.length} linhas.</p>}
          </div>
          <div className="grid gap-3 border-t border-linha px-6 py-4">
            <label className="grid gap-1 text-[13px] font-semibold">
              Base legal (LGPD) para estas pessoas
              <Selecao value={base} onChange={(e) => setBase(e.target.value)}>
                {Object.entries(BASE_LEGAL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </Selecao>
            </label>
            {validas.length > LIMITE && <Aviso>São {validas.length} linhas válidas. Divida a planilha em partes de até {LIMITE}.</Aviso>}
            {erro && <Aviso>{erro}</Aviso>}
            <div className="flex flex-wrap items-center gap-3">
              <Botao variante="primario" disabled={pendente || validas.length === 0 || validas.length > LIMITE || mapa?.nome === -1} onClick={importar}>
                {pendente ? "Importando…" : `Importar ${validas.length} pessoa${validas.length === 1 ? "" : "s"}`}
              </Botao>
              <span className="text-[12.5px] text-suave">Quem já existe (mesmo e-mail) é reaproveitado, sem duplicar.</span>
            </div>
          </div>
        </Cartao>
      )}
      {erro && !analise && <Aviso>{erro}</Aviso>}
    </div>
  );
}
