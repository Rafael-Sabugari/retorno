"use client";
import { useState, useTransition } from "react";
import { moverEtapa } from "@/actions/candidatos";

/** Seletor para mover a candidatura de etapa, com "Desfazer" logo após a mudança. */
export function MoverEtapa({ id, atual, etapas, nome, compacto }: { id: string; atual: string | null; etapas: { id: string; nome: string }[]; nome: string; compacto?: boolean }) {
  const [pendente, iniciar] = useTransition();
  const [erro, setErro] = useState("");
  const [desfazer, setDesfazer] = useState<string | null>(null);

  const mover = (para: string, de: string | null) => {
    setErro("");
    const f = new FormData();
    f.set("id", id);
    f.set("etapa_id", para);
    iniciar(async () => {
      try { await moverEtapa(f); setDesfazer(de); } catch (e) { setErro(e instanceof Error ? e.message : "Erro ao mover."); }
    });
  };

  return (
    <div className="grid gap-1">
      <select aria-label={`Mover ${nome} para outra etapa`} value={atual ?? ""} disabled={pendente}
        onChange={(e) => mover(e.target.value, atual)}
        className={`rounded-md border border-linha bg-cartao text-tinta focus:border-pri focus:outline-none ${compacto ? "min-h-8 px-1.5 text-[12.5px]" : "min-h-10 px-2 text-[14px]"}`}>
        {etapas.map((e) => <option key={e.id} value={e.id}>{compacto ? `Mover: ${e.nome}` : e.nome}</option>)}
      </select>
      {pendente && <span role="status" className="text-[12px] text-suave">Movendo…</span>}
      {!pendente && desfazer && (
        <span role="status" className="text-[12px]">
          <span className="text-ok">Movido.</span>{" "}
          <button className="font-semibold text-pri underline underline-offset-2" onClick={() => { mover(desfazer, null); }}>Desfazer</button>
        </span>
      )}
      {erro && <span role="alert" className="text-[12px] font-medium text-atraso">{erro}</span>}
    </div>
  );
}
