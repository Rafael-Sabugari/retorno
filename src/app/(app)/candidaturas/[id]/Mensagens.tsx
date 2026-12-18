"use client";
import { useActionState, useState, useTransition } from "react";
import { mudarEstadoMensagem, prepararMensagem } from "@/actions/mensagens";
import type { Estado } from "@/actions/auth";
import { Aviso, Botao, Campo, Entrada, Etiqueta, Selecao, Texto } from "@/components/ui";
import { BotaoEnviar } from "@/components/app/BotaoEnviar";
import { CANAIS, ESTADO_MENSAGEM, faltando, linkEmail, linkWhatsapp, preencher, type Canal, type Valores } from "@/lib/modelos";
import { dataHora } from "@/lib/formato";

type Modelo = { id: string; nome: string; assunto: string; corpo: string };
type Mensagem = { id: string; canal: Canal; assunto: string | null; texto: string; estado: keyof typeof ESTADO_MENSAGEM; criado_em: string; confirmada_em: string | null; confirmada_por_nome: string | null };

export function NovaMensagem({ candidaturaId, modelos, valores, telefone, temPrazo }: {
  candidaturaId: string; modelos: Modelo[]; valores: Valores; telefone: string | null; temPrazo: boolean;
}) {
  const [estado, acao] = useActionState<Estado & { id?: string }, FormData>(prepararMensagem, {});
  const [aberto, setAberto] = useState(false);
  const [modeloId, setModeloId] = useState("");
  const [canal, setCanal] = useState<Canal>(telefone ? "whatsapp" : "email");
  const [assunto, setAssunto] = useState("");
  const [texto, setTexto] = useState("");

  const escolher = (id: string) => {
    setModeloId(id);
    const m = modelos.find((x) => x.id === id);
    if (m) { setTexto(preencher(m.corpo, valores)); setAssunto(preencher(m.assunto, valores)); }
  };
  const falta = faltando(texto + " " + assunto);

  // Depois de salvar, fecha e limpa.
  const [visto, setVisto] = useState(estado);
  if (estado !== visto) { setVisto(estado); if (estado.ok) { setAberto(false); setTexto(""); setAssunto(""); setModeloId(""); } }

  if (!aberto)
    return (
      <div className="flex flex-wrap items-center gap-3">
        <Botao variante="primario" onClick={() => setAberto(true)}>Escrever mensagem</Botao>
        {estado.ok && <span role="status" className="text-[13px] font-medium text-ok">{estado.ok}</span>}
      </div>
    );

  return (
    <form action={acao} className="grid gap-3 rounded-lg bg-claro p-4">
      <input type="hidden" name="candidatura_id" value={candidaturaId} />
      <input type="hidden" name="modelo_id" value={modeloId} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo rotulo="Modelo">
          <Selecao value={modeloId} onChange={(e) => escolher(e.target.value)}>
            <option value="">Escrever do zero</option>
            {modelos.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
          </Selecao>
        </Campo>
        <Campo rotulo="Canal">
          <Selecao name="canal" value={canal} onChange={(e) => setCanal(e.target.value as Canal)}>
            {Object.entries(CANAIS).filter(([k]) => k !== "portal").map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Selecao>
        </Campo>
      </div>
      {canal === "email" && <Campo rotulo="Assunto"><Entrada name="assunto" value={assunto} onChange={(e) => setAssunto(e.target.value)} maxLength={200} /></Campo>}
      {canal !== "email" && <input type="hidden" name="assunto" value={assunto} />}
      <Campo rotulo="Mensagem">
        <Texto name="texto" value={texto} onChange={(e) => setTexto(e.target.value)} rows={7} maxLength={5000} required />
      </Campo>
      {falta.length > 0 && (
        <Aviso tom="pri">
          Complete no texto: {falta.map((f) => `{${f}}`).join(", ")}.
          {falta.includes("prazo") && !temPrazo && " Ainda não há prazo de retorno combinado — combine um ao lado ou escreva a data."}
        </Aviso>
      )}
      <label className="flex items-start gap-2 text-[13px]">
        <input type="checkbox" name="ja_enviada" className="mt-0.5 h-4 w-4 accent-[var(--color-pri)]" />
        <span>Já enviei/falei por fora — só quero registrar no histórico</span>
      </label>
      <p className="text-[12px] text-suave">O Retorno não envia nada sozinho. Você envia pelo seu WhatsApp ou e-mail e confirma aqui.</p>
      <div className="flex flex-wrap gap-2">
        <BotaoEnviar pendente="Salvando…">Salvar mensagem</BotaoEnviar>
        <Botao type="button" variante="fantasma" onClick={() => setAberto(false)}>Cancelar</Botao>
      </div>
      {estado.erro && <Aviso>{estado.erro}</Aviso>}
    </form>
  );
}

export function ListaMensagens({ candidaturaId, mensagens, telefone, email, temPrazo }: { candidaturaId: string; mensagens: Mensagem[]; telefone: string | null; email: string | null; temPrazo: boolean }) {
  if (mensagens.length === 0) return <p className="text-[13px] text-suave">Nenhuma mensagem registrada ainda.</p>;
  return (
    <ol className="grid gap-3">
      {mensagens.map((m) => <ItemMensagem key={m.id} m={m} candidaturaId={candidaturaId} telefone={telefone} email={email} temPrazo={temPrazo} />)}
    </ol>
  );
}

function ItemMensagem({ m, candidaturaId, telefone, email, temPrazo }: { m: Mensagem; candidaturaId: string; telefone: string | null; email: string | null; temPrazo: boolean }) {
  const [pendente, iniciar] = useTransition();
  const [erro, setErro] = useState("");
  const [confirmando, setConfirmando] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const final = m.estado === "enviada" || m.estado === "descartada";
  const est = ESTADO_MENSAGEM[m.estado];

  const mudar = (estado: string, extra: Record<string, string> = {}) => {
    setErro("");
    const f = new FormData();
    f.set("id", m.id); f.set("candidatura_id", candidaturaId); f.set("estado", estado);
    Object.entries(extra).forEach(([k, v]) => f.set(k, v));
    iniciar(async () => { try { await mudarEstadoMensagem(f); setConfirmando(false); } catch (e) { setErro(e instanceof Error ? e.message : "Erro"); } });
  };

  const copiar = async () => {
    try { await navigator.clipboard.writeText(m.canal === "email" && m.assunto ? `${m.assunto}\n\n${m.texto}` : m.texto); setCopiado(true); }
    catch { setErro("Não consegui copiar. Selecione o texto e copie manualmente."); return; }
    if (m.estado === "preparada") mudar("copiada");
  };
  const abrir = () => {
    const url = m.canal === "email" ? linkEmail(email, m.assunto ?? "", m.texto) : linkWhatsapp(telefone, m.texto);
    window.open(url, "_blank", "noopener,noreferrer");
    if (m.estado !== "aberta") mudar("aberta");
  };

  return (
    <li className={`rounded-lg border p-3.5 ${final ? "border-linha bg-claro/40" : "border-pri/30"}`}>
      <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-suave">
        <Etiqueta tom={est.tom}>{est.nome}</Etiqueta>
        <span>{CANAIS[m.canal]} · {dataHora(m.criado_em)}</span>
        {m.estado === "enviada" && m.confirmada_em && <span>· confirmado por {m.confirmada_por_nome ?? "—"} em {dataHora(m.confirmada_em)}</span>}
      </div>
      {m.assunto && <div className="mt-2 text-[13.5px] font-semibold">{m.assunto}</div>}
      <p className={`mt-1.5 whitespace-pre-line text-[14px] ${m.estado === "descartada" ? "text-suave line-through" : ""}`}>{m.texto}</p>
      {!final && !confirmando && (
        <div className="mt-3 flex flex-wrap gap-2">
          <Botao className="min-h-9" disabled={pendente} onClick={copiar}>{copiado ? "Copiado ✓" : "Copiar texto"}</Botao>
          {(m.canal === "whatsapp" || m.canal === "email") && (
            <Botao className="min-h-9" disabled={pendente} onClick={abrir}>{m.canal === "email" ? "Abrir no e-mail" : "Abrir no WhatsApp"}</Botao>
          )}
          <Botao variante="primario" className="min-h-9" disabled={pendente} onClick={() => setConfirmando(true)}>Confirmar que enviei</Botao>
          <Botao variante="fantasma" className="min-h-9" disabled={pendente} onClick={() => mudar("descartada")}>Descartar</Botao>
        </div>
      )}
      {confirmando && (
        <form className="mt-3 grid gap-2 rounded-lg bg-claro p-3" onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          mudar("enviada", Object.fromEntries([...f.entries()].map(([k, v]) => [k, String(v)])));
        }}>
          <div className="text-[13.5px] font-semibold">Você enviou esta mensagem ao candidato?</div>
          {temPrazo && (
            <>
              <label className="flex items-start gap-2 text-[13px]"><input type="checkbox" name="cumpre_retorno" className="mt-0.5 h-4 w-4 accent-[var(--color-pri)]" />Esta mensagem é o retorno que prometemos (marca o prazo como cumprido)</label>
              <label className="flex items-start gap-2 text-[13px]"><input type="checkbox" name="informa_prazo" defaultChecked className="mt-0.5 h-4 w-4 accent-[var(--color-pri)]" />Ela informa ao candidato a data do próximo retorno</label>
            </>
          )}
          <div className="flex gap-2">
            <Botao type="submit" variante="primario" className="min-h-9" disabled={pendente}>{pendente ? "Salvando…" : "Sim, enviei"}</Botao>
            <Botao type="button" variante="fantasma" className="min-h-9" onClick={() => setConfirmando(false)}>Ainda não</Botao>
          </div>
        </form>
      )}
      {erro && <p role="alert" className="mt-2 text-[12.5px] font-medium text-atraso">{erro}</p>}
    </li>
  );
}
