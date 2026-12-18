"use client";
import { useState, useTransition } from "react";
import { mudarStatusVaga } from "@/actions/vagas";
import { Botao } from "@/components/ui";

type Acao = { para: string; rotulo: string; confirmar?: string; variante?: "primario" | "secundario" | "perigo" };

const ACOES: Record<string, Acao[]> = {
  rascunho: [{ para: "aberta", rotulo: "Abrir vaga", variante: "primario" }, { para: "arquivada", rotulo: "Arquivar rascunho", confirmar: "O rascunho sai da lista de vagas em andamento. Dá para recuperar em Arquivadas." }],
  aberta: [{ para: "pausada", rotulo: "Pausar" }, { para: "encerrada", rotulo: "Encerrar vaga", variante: "perigo", confirmar: "A vaga sai da lista de vagas em andamento. Avise os candidatos que ainda aguardam retorno — dá para reabrir depois." }],
  pausada: [{ para: "aberta", rotulo: "Retomar", variante: "primario" }, { para: "encerrada", rotulo: "Encerrar vaga", variante: "perigo", confirmar: "A vaga sai da lista de vagas em andamento. Avise os candidatos que ainda aguardam retorno — dá para reabrir depois." }],
  encerrada: [{ para: "aberta", rotulo: "Reabrir" }, { para: "arquivada", rotulo: "Arquivar", confirmar: "A vaga vai para Arquivadas. Dá para desarquivar quando quiser." }],
  arquivada: [{ para: "encerrada", rotulo: "Desarquivar" }],
};

// Mesmas transições permitidas no servidor: só oferece "Desfazer" quando a volta é possível.
const PODE: Record<string, string[]> = { aberta: ["pausada", "encerrada"], pausada: ["aberta", "encerrada"], encerrada: ["aberta", "arquivada"], arquivada: ["encerrada"] };

const DESFAZER: Record<string, string> = { pausada: "Vaga pausada.", aberta: "Vaga aberta.", encerrada: "Vaga encerrada.", arquivada: "Vaga arquivada." };

export function AcoesStatus({ id, status }: { id: string; status: string }) {
  const [confirmando, setConfirmando] = useState<Acao | null>(null);
  const [aviso, setAviso] = useState<{ texto: string; voltar?: string } | null>(null);
  const [erro, setErro] = useState("");
  const [pendente, iniciar] = useTransition();

  const mudar = (para: string, anterior?: string) => {
    setErro("");
    const f = new FormData();
    f.set("id", id);
    f.set("status", para);
    iniciar(async () => {
      try {
        await mudarStatusVaga(f);
        setConfirmando(null);
        setAviso({ texto: DESFAZER[para] ?? "Status alterado.", voltar: anterior && PODE[para]?.includes(anterior) ? anterior : undefined });
      } catch (e) {
        setErro(e instanceof Error ? e.message : "Erro ao mudar o status.");
      }
    });
  };

  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap gap-2">
        {(ACOES[status] ?? []).map((a) => (
          <Botao key={a.para} variante={a.variante ?? "secundario"} disabled={pendente}
            onClick={() => (a.confirmar ? setConfirmando(a) : mudar(a.para, status))}>
            {a.rotulo}
          </Botao>
        ))}
      </div>
      {confirmando && (
        <div role="alertdialog" aria-labelledby="conf-titulo" className="rounded-lg border border-linha bg-cartao p-4 shadow-sm">
          <div id="conf-titulo" className="font-semibold">{confirmando.rotulo}?</div>
          <p className="mt-1 text-[13px] text-suave">{confirmando.confirmar}</p>
          <div className="mt-3 flex gap-2">
            <Botao variante={confirmando.variante === "perigo" ? "perigo" : "primario"} disabled={pendente} onClick={() => mudar(confirmando.para, status)} autoFocus>
              {pendente ? "Aguarde…" : `Sim, ${confirmando.rotulo.toLowerCase()}`}
            </Botao>
            <Botao variante="fantasma" onClick={() => setConfirmando(null)}>Cancelar</Botao>
          </div>
        </div>
      )}
      {aviso && (
        <div role="status" className="flex flex-wrap items-center gap-3 text-[13px]">
          <span className="font-medium text-ok">{aviso.texto}</span>
          {aviso.voltar && (
            <button disabled={pendente} onClick={() => mudar(aviso.voltar!)} className="font-semibold text-pri underline underline-offset-4">Desfazer</button>
          )}
        </div>
      )}
      {erro && <div role="alert" className="text-[13px] font-medium text-atraso">{erro}</div>}
    </div>
  );
}
