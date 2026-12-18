"use client";
import { useActionState, useState, useTransition } from "react";
import { cumprirPrazo, definirPrazo, marcarComunicado, reabrirPrazo, remarcarPrazo } from "@/actions/compromissos";
import type { Estado } from "@/actions/auth";
import { Aviso, Botao, Campo, Entrada, Etiqueta, Texto } from "@/components/ui";
import { BotaoEnviar } from "@/components/app/BotaoEnviar";
import { dataExtenso, dataHora, hojeMais, prazoRelativo } from "@/lib/formato";

type Compromisso = { id: string; prometido_para: string; comunicado_em: string | null };

function Comunicado() {
  return (
    <label className="flex items-start gap-2 text-[13px]">
      <input type="checkbox" name="comunicado" className="mt-0.5 h-4 w-4 accent-[var(--color-pri)]" />
      <span>Já informei esta data ao candidato</span>
    </label>
  );
}

export function CartaoRetorno({ candidaturaId, compromisso, prazoPadrao, nome, podeEditar, ultimoCumprido }: {
  candidaturaId: string; compromisso: Compromisso | null; prazoPadrao: number; nome: string; podeEditar: boolean; ultimoCumprido: Compromisso | null;
}) {
  const [estadoDef, acaoDef] = useActionState<Estado, FormData>(definirPrazo, {});
  const [estadoRem, acaoRem] = useActionState<Estado, FormData>(remarcarPrazo, {});
  const [remarcando, setRemarcando] = useState(false);
  const [desfazer, setDesfazer] = useState<string | null>(null);
  const [erro, setErro] = useState("");
  const [pendente, iniciar] = useTransition();
  const primeiro = nome.split(" ")[0];

  const rodar = (fn: (f: FormData) => Promise<void>, id: string, depois?: () => void) => {
    setErro("");
    const f = new FormData();
    f.set("id", id);
    f.set("candidatura_id", candidaturaId);
    iniciar(async () => { try { await fn(f); depois?.(); } catch (e) { setErro(e instanceof Error ? e.message : "Erro"); } });
  };

  // Remarcação bem-sucedida fecha o formulário.
  const [visto, setVisto] = useState(estadoRem);
  if (estadoRem !== visto) { setVisto(estadoRem); if (estadoRem.ok) setRemarcando(false); }

  if (!compromisso) {
    return (
      <div className="grid gap-3">
        {desfazer && ultimoCumprido ? (
          <div role="status" className="flex flex-wrap items-center gap-2 text-[13.5px]">
            <span className="font-medium text-ok">Retorno registrado como dado.</span>
            <button disabled={pendente} className="font-semibold text-pri underline underline-offset-4" onClick={() => rodar(reabrirPrazo, ultimoCumprido.id, () => setDesfazer(null))}>Desfazer</button>
          </div>
        ) : (
          <p className="text-[13.5px] text-suave">Nenhum prazo combinado com {primeiro} no momento.</p>
        )}
        {podeEditar && (
          <form action={acaoDef} className="grid gap-3 rounded-lg bg-claro p-3.5">
            <input type="hidden" name="candidatura_id" value={candidaturaId} />
            <Campo rotulo={`Quando ${primeiro} terá notícias?`} ajuda={`Sugestão: ${prazoPadrao} dia${prazoPadrao === 1 ? "" : "s"}, o prazo desta etapa.`}>
              <Entrada type="date" name="data" defaultValue={hojeMais(prazoPadrao)} min={hojeMais(0)} max={hojeMais(120)} required />
            </Campo>
            <Comunicado />
            <BotaoEnviar pendente="Salvando…">Combinar prazo</BotaoEnviar>
            {estadoDef.erro && <Aviso>{estadoDef.erro}</Aviso>}
          </form>
        )}
        {erro && <p role="alert" className="text-[12.5px] font-medium text-atraso">{erro}</p>}
      </div>
    );
  }

  const rel = prazoRelativo(compromisso.prometido_para);
  return (
    <div className="grid gap-3">
      <div>
        <div className="text-[12px] font-semibold uppercase tracking-wide text-suave">Notícias até</div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[20px] font-bold capitalize">{dataExtenso(compromisso.prometido_para)}</span>
          <Etiqueta tom={rel.tom}>{rel.texto}</Etiqueta>
        </div>
        <div className="mt-1 text-[12.5px]">
          {compromisso.comunicado_em
            ? <span className="text-ok">✓ Informado a {primeiro} em {dataHora(compromisso.comunicado_em)}</span>
            : <span className="text-atencao">{primeiro} ainda não foi avisado(a) desta data.</span>}
        </div>
      </div>
      {rel.tom === "atraso" && <Aviso>O prazo prometido a {primeiro} venceu. Dê o retorno ou remarque explicando o motivo.</Aviso>}
      {podeEditar && !remarcando && (
        <div className="flex flex-wrap gap-2">
          <Botao variante="primario" disabled={pendente} onClick={() => rodar(cumprirPrazo, compromisso.id, () => setDesfazer(compromisso.id))}>Retorno dado</Botao>
          <Botao disabled={pendente} onClick={() => setRemarcando(true)}>Remarcar</Botao>
          {!compromisso.comunicado_em && <Botao variante="fantasma" disabled={pendente} onClick={() => rodar(marcarComunicado, compromisso.id)}>Já avisei</Botao>}
        </div>
      )}
      {remarcando && (
        <form action={acaoRem} className="grid gap-3 rounded-lg bg-claro p-3.5">
          <input type="hidden" name="id" value={compromisso.id} />
          <input type="hidden" name="candidatura_id" value={candidaturaId} />
          <Campo rotulo="Nova data">
            <Entrada type="date" name="data" defaultValue={hojeMais(Math.max(rel.dias, 0) + 2)} min={hojeMais(0)} max={hojeMais(120)} required />
          </Campo>
          <Campo rotulo="Motivo" ajuda="Fica no histórico. Seja transparente — é isso que você vai dizer ao candidato.">
            <Texto name="motivo" rows={2} maxLength={300} required placeholder="Ex.: o gestor pediu mais uma rodada de entrevistas" />
          </Campo>
          <Comunicado />
          <div className="flex gap-2">
            <BotaoEnviar pendente="Remarcando…">Remarcar</BotaoEnviar>
            <Botao type="button" variante="fantasma" onClick={() => setRemarcando(false)}>Cancelar</Botao>
          </div>
          {estadoRem.erro && <Aviso>{estadoRem.erro}</Aviso>}
        </form>
      )}
      {erro && <p role="alert" className="text-[12.5px] font-medium text-atraso">{erro}</p>}
    </div>
  );
}
