"use client";
import { useState, useTransition } from "react";
import { mudarPapel, removerMembro } from "@/actions/config";
import { PAPEIS_CLIENTE, type PapelC } from "./papeis";

export function LinhaMembro({ usuarioId, papel, voce, iniciais, nome, email }: { usuarioId: string; papel: PapelC; voce: boolean; iniciais: string; nome: string; email: string }) {
  const [erro, setErro] = useState("");
  const [confirmar, setConfirmar] = useState(false);
  const [pendente, iniciar] = useTransition();
  const rodar = (fn: (f: FormData) => Promise<void>, dados: Record<string, string>) => {
    setErro("");
    const f = new FormData();
    Object.entries(dados).forEach(([k, v]) => f.set(k, v));
    iniciar(async () => { try { await fn(f); setConfirmar(false); } catch (e) { setErro(e instanceof Error ? e.message : "Erro"); } });
  };
  return (
    <li className="flex flex-wrap items-center gap-3 px-6 py-3.5">
      <span className="grid h-9 w-9 place-items-center rounded-full bg-pri-claro text-[12px] font-semibold text-pri">{iniciais}</span>
      <div className="min-w-0 flex-1">
        <div className="truncate font-semibold">{nome}{voce && <span className="font-normal text-suave"> (você)</span>}</div>
        <div className="truncate text-[12.5px] text-suave">{email}</div>
        {erro && <div role="alert" className="text-[12.5px] font-medium text-atraso">{erro}</div>}
      </div>
      <select aria-label={`Papel de ${nome}`} defaultValue={papel} disabled={pendente}
        onChange={(e) => rodar(mudarPapel, { usuario_id: usuarioId, papel: e.target.value })}
        className="min-h-10 rounded-lg border border-linha bg-cartao px-2 text-[14px]">
        {(Object.keys(PAPEIS_CLIENTE) as PapelC[]).map((p) => <option key={p} value={p}>{PAPEIS_CLIENTE[p]}</option>)}
      </select>
      {!voce && (confirmar ? (
        <span className="flex items-center gap-2 text-[13px]">
          Remover {nome.split(" ")[0]}?
          <button disabled={pendente} onClick={() => rodar(removerMembro, { usuario_id: usuarioId })} className="font-semibold text-atraso underline underline-offset-4">Sim, remover</button>
          <button onClick={() => setConfirmar(false)} className="font-semibold underline underline-offset-4">Cancelar</button>
        </span>
      ) : (
        <button onClick={() => setConfirmar(true)} className="text-[13px] font-semibold text-atraso underline underline-offset-4">Remover</button>
      ))}
    </li>
  );
}
