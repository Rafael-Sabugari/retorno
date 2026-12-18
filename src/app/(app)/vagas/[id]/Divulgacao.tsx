"use client";
import { useState, useTransition } from "react";
import { configurarDivulgacao } from "@/actions/divulgacao";
import { Botao } from "@/components/ui";

type Opcoes = { publica: boolean; mostrar_salario: boolean; mostrar_cliente: boolean };

export function Divulgacao({ vagaId, slug, aberta, inicial, temCliente, temSalario, base }: {
  vagaId: string; slug: string | null; aberta: boolean; inicial: Opcoes; temCliente: boolean; temSalario: boolean; base: string;
}) {
  const [o, setO] = useState(inicial);
  const [erro, setErro] = useState("");
  const [copiado, setCopiado] = useState(false);
  const [pendente, iniciar] = useTransition();
  const url = slug ? `${base}/vaga/${slug}` : null;

  const salvar = (novo: Opcoes) => {
    setErro(""); const antes = o; setO(novo);
    iniciar(async () => { try { await configurarDivulgacao(vagaId, novo); } catch (e) { setO(antes); setErro(e instanceof Error ? e.message : "Erro"); } });
  };
  const linkedin = url ? `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(`${url}?origem=linkedin`)}` : "";

  return (
    <div className="grid gap-3">
      <label className="flex items-start gap-3">
        <input type="checkbox" className="mt-0.5 h-5 w-5 accent-[var(--color-pri)]" checked={o.publica} disabled={pendente || (!aberta && !o.publica)}
          onChange={(e) => salvar({ ...o, publica: e.target.checked })} />
        <span>
          <span className="block text-[14px] font-semibold">Receber candidaturas por uma página pública</span>
          <span className="block text-[12.5px] text-suave">{aberta ? "Quem se candidata entra na primeira etapa, com o aceite da LGPD registrado." : "Abra a vaga para poder publicá-la."}</span>
        </span>
      </label>
      {o.publica && (
        <>
          <div className="grid gap-1.5 pl-8 text-[13px]">
            {temSalario && <label className="flex items-center gap-2"><input type="checkbox" className="h-4 w-4 accent-[var(--color-pri)]" checked={o.mostrar_salario} disabled={pendente} onChange={(e) => salvar({ ...o, mostrar_salario: e.target.checked })} />Mostrar a faixa salarial</label>}
            {temCliente && <label className="flex items-center gap-2"><input type="checkbox" className="h-4 w-4 accent-[var(--color-pri)]" checked={o.mostrar_cliente} disabled={pendente} onChange={(e) => salvar({ ...o, mostrar_cliente: e.target.checked })} />Mostrar o nome do cliente (senão, aparece só a sua empresa)</label>}
          </div>
          {url && (
            <div className="grid gap-2 rounded-lg bg-claro p-3">
              <input readOnly value={url} onFocus={(e) => e.target.select()} aria-label="Endereço público da vaga" className="min-h-9 w-full rounded-md border border-linha bg-cartao px-2 text-[12.5px]" />
              <div className="flex flex-wrap gap-2">
                <a href={linkedin} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-9 items-center gap-2 rounded-lg bg-[#0a66c2] px-3 text-[13px] font-semibold text-white hover:opacity-90">
                  <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden fill="currentColor"><path d="M20.45 20.45h-3.56v-5.57c0-1.33-.03-3.04-1.85-3.04-1.86 0-2.14 1.45-2.14 2.94v5.67H9.34V9h3.42v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46zM5.34 7.43a2.07 2.07 0 1 1 0-4.13 2.07 2.07 0 0 1 0 4.13zM7.12 20.45H3.56V9h3.56z"/></svg>
                  Compartilhar no LinkedIn
                </a>
                <Botao className="min-h-9" onClick={async () => { try { await navigator.clipboard.writeText(url); setCopiado(true); } catch { setErro("Selecione o endereço e copie."); } }}>{copiado ? "Copiado ✓" : "Copiar endereço"}</Botao>
                <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-9 items-center rounded-lg px-3 text-[13px] font-semibold text-pri hover:underline">Ver página</a>
              </div>
              <p className="text-[12px] text-suave">Pelo botão do LinkedIn, as candidaturas chegam marcadas com origem “LinkedIn”.</p>
            </div>
          )}
        </>
      )}
      {erro && <p role="alert" className="text-[12.5px] font-medium text-atraso">{erro}</p>}
    </div>
  );
}
