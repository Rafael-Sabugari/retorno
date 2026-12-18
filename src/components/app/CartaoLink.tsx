"use client";
import { useState, useTransition } from "react";
import { revogarLink } from "@/actions/links";
import { Botao, Campo, Entrada } from "@/components/ui";
import { dataHora } from "@/lib/formato";

type Ativo = { id: string; criado_em: string; ultimo_acesso_em: string | null; expira_em: string; rotulo: string } | null;

/** Gera, mostra uma vez e desativa links sem login (candidato ou cliente). */
export function CartaoLink({ ativo, gerar, explicacao, pedirRotulo }: {
  ativo: Ativo; gerar: (rotulo: string) => Promise<string>; explicacao: string; pedirRotulo?: string;
}) {
  const [url, setUrl] = useState("");
  const [rotulo, setRotulo] = useState("");
  const [copiado, setCopiado] = useState(false);
  const [erro, setErro] = useState("");
  const [confirmarNovo, setConfirmarNovo] = useState(false);
  const [pendente, iniciar] = useTransition();

  const criar = () => {
    setErro(""); setCopiado(false);
    iniciar(async () => { try { setUrl(await gerar(rotulo)); setConfirmarNovo(false); } catch (e) { setErro(e instanceof Error ? e.message : "Erro"); } });
  };
  const copiar = async () => { try { await navigator.clipboard.writeText(url); setCopiado(true); } catch { setErro("Selecione o link e copie manualmente."); } };

  return (
    <div className="grid gap-3">
      <p className="text-[12.5px] text-suave">{explicacao}</p>
      {url && (
        <div className="grid gap-2 rounded-lg border border-ok/30 bg-ok-claro/50 p-3">
          <div className="text-[12.5px] font-semibold text-ok">Link criado. Copie agora — por segurança ele não aparece de novo.</div>
          <input readOnly value={url} onFocus={(e) => e.target.select()} aria-label="Link gerado" className="min-h-9 w-full rounded-md border border-linha bg-cartao px-2 font-mono text-[12px]" />
          <Botao className="min-h-9 w-fit" variante="primario" onClick={copiar}>{copiado ? "Copiado ✓" : "Copiar link"}</Botao>
        </div>
      )}
      {!url && ativo && (
        <div className="text-[13px]">
          <div><span className="font-semibold text-ok">Link ativo</span>{ativo.rotulo && ` · ${ativo.rotulo}`}</div>
          <div className="text-[12px] text-suave">Criado {dataHora(ativo.criado_em)} · {ativo.ultimo_acesso_em ? `último acesso ${dataHora(ativo.ultimo_acesso_em)}` : "ainda não foi aberto"}</div>
        </div>
      )}
      {pedirRotulo && !url && (!ativo || confirmarNovo) && (
        <Campo rotulo={pedirRotulo}><Entrada value={rotulo} onChange={(e) => setRotulo(e.target.value)} maxLength={80} /></Campo>
      )}
      <div className="flex flex-wrap gap-2">
        {!ativo && !url && <Botao className="min-h-9" variante="primario" disabled={pendente} onClick={criar}>{pendente ? "Gerando…" : "Gerar link"}</Botao>}
        {(ativo || url) && !confirmarNovo && <Botao className="min-h-9" disabled={pendente} onClick={() => setConfirmarNovo(true)}>Gerar novo link</Botao>}
        {confirmarNovo && (
          <span className="flex flex-wrap items-center gap-2 text-[12.5px]">
            O link atual deixa de funcionar.
            <Botao className="min-h-9" variante="primario" disabled={pendente} onClick={criar}>{pendente ? "Gerando…" : "Gerar mesmo assim"}</Botao>
            <Botao className="min-h-9" variante="fantasma" onClick={() => setConfirmarNovo(false)}>Cancelar</Botao>
          </span>
        )}
        {ativo && !url && !confirmarNovo && (
          <Botao className="min-h-9" variante="fantasma" disabled={pendente} onClick={() => iniciar(async () => { try { await revogarLink(ativo.id); } catch (e) { setErro(e instanceof Error ? e.message : "Erro"); } })}>Desativar link</Botao>
        )}
      </div>
      {erro && <p role="alert" className="text-[12.5px] font-medium text-atraso">{erro}</p>}
    </div>
  );
}
