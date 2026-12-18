"use client";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { adicionarNota, encerrarCandidatura, reativarCandidatura, registrarFeedback } from "@/actions/candidatos";
import type { Estado } from "@/actions/auth";
import { Aviso, Botao, Campo, Selecao, Texto } from "@/components/ui";
import { BotaoEnviar } from "@/components/app/BotaoEnviar";

export function AcoesCandidatura({ id, status, nome }: { id: string; status: string; nome: string }) {
  const [modo, setModo] = useState<"reprovada" | "desistiu" | null>(null);
  const [motivo, setMotivo] = useState("");
  const [erro, setErro] = useState("");
  const [pendente, iniciar] = useTransition();

  const rodar = (fn: (f: FormData) => Promise<void>, dados: Record<string, string>) => {
    setErro("");
    const f = new FormData();
    Object.entries(dados).forEach(([k, v]) => f.set(k, v));
    iniciar(async () => { try { await fn(f); setModo(null); setMotivo(""); } catch (e) { setErro(e instanceof Error ? e.message : "Erro"); } });
  };

  if (status !== "ativa")
    return (
      <div className="grid gap-2">
        <Botao disabled={pendente} onClick={() => rodar(reativarCandidatura, { id })}>{pendente ? "Reativando…" : "Voltar para o processo"}</Botao>
        <p className="text-[12.5px] text-suave">Volta para a última etapa ativa em que {nome.split(" ")[0]} esteve.</p>
        {erro && <p role="alert" className="text-[12.5px] font-medium text-atraso">{erro}</p>}
      </div>
    );

  return (
    <div className="grid gap-2">
      {!modo && (
        <div className="flex flex-wrap gap-2">
          <Botao variante="perigo" onClick={() => setModo("reprovada")}>Não seguir com {nome.split(" ")[0]}</Botao>
          <Botao onClick={() => setModo("desistiu")}>Candidato desistiu</Botao>
        </div>
      )}
      {modo && (
        <div role="alertdialog" aria-labelledby="enc-t" className="grid gap-3 rounded-lg border border-linha p-4">
          <div id="enc-t" className="font-semibold">{modo === "reprovada" ? `Encerrar a participação de ${nome}?` : `Registrar que ${nome} desistiu?`}</div>
          <Campo rotulo={modo === "reprovada" ? "Motivo (interno)" : "O que a pessoa disse (opcional)"} ajuda="Fica no histórico. Nenhuma mensagem é enviada ao candidato automaticamente.">
            <Texto value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={500} rows={2} autoFocus />
          </Campo>
          <div className="flex flex-wrap gap-2">
            <Botao variante="perigo" disabled={pendente} onClick={() => rodar(encerrarCandidatura, { id, tipo: modo, motivo })}>{pendente ? "Salvando…" : "Confirmar"}</Botao>
            <Botao variante="fantasma" onClick={() => setModo(null)}>Cancelar</Botao>
          </div>
          <p className="text-[12px] text-suave">Dá para desfazer depois com “Voltar para o processo”.</p>
        </div>
      )}
      {erro && <p role="alert" className="text-[12.5px] font-medium text-atraso">{erro}</p>}
    </div>
  );
}

function useLimparAoSalvar(estado: Estado) {
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (estado.ok) ref.current?.reset(); }, [estado]);
  return ref;
}

export function FormNota({ id }: { id: string }) {
  const [estado, acao] = useActionState<Estado, FormData>(adicionarNota, {});
  const ref = useLimparAoSalvar(estado);
  return (
    <form ref={ref} action={acao} className="grid gap-2">
      <input type="hidden" name="id" value={id} />
      <Texto name="texto" rows={3} maxLength={5000} required aria-label="Nova nota interna" placeholder="Escreva uma observação para a equipe…" />
      <div className="flex flex-wrap items-center gap-3">
        <BotaoEnviar variante="secundario" pendente="Salvando…">Salvar nota</BotaoEnviar>
        {estado.ok && <span role="status" className="text-[13px] text-ok">{estado.ok}</span>}
      </div>
      {estado.erro && <Aviso>{estado.erro}</Aviso>}
    </form>
  );
}

export function FormFeedback({ id, gestor }: { id: string; gestor: boolean }) {
  const [estado, acao] = useActionState<Estado, FormData>(registrarFeedback, {});
  const ref = useLimparAoSalvar(estado);
  return (
    <form ref={ref} action={acao} className="grid gap-3">
      <input type="hidden" name="id" value={id} />
      <fieldset className="grid gap-1.5">
        <legend className="mb-1 text-[13px] font-semibold">Sua recomendação</legend>
        <div className="flex flex-wrap gap-2">
          {[["avancar", "Avançar"], ["seguir_avaliando", "Seguir avaliando"], ["nao_avancar", "Não avançar"]].map(([v, r]) => (
            <label key={v} className="flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border border-linha px-3 text-[13.5px] has-[:checked]:border-pri has-[:checked]:bg-pri-claro has-[:checked]:font-semibold">
              <input type="radio" name="recomendacao" value={v} required className="accent-[var(--color-pri)]" />{r}
            </label>
          ))}
        </div>
      </fieldset>
      <Campo rotulo="Comentário" ajuda="Baseie-se nos critérios da vaga. Isso ajuda a dar um retorno justo ao candidato.">
        <Texto name="texto" rows={3} maxLength={5000} />
      </Campo>
      {!gestor && (
        <Campo rotulo="Quem pode ver">
          <Selecao name="visibilidade" defaultValue="compartilhada">
            <option value="compartilhada">Equipe e gestor da vaga</option>
            <option value="interna">Só a equipe de recrutamento</option>
          </Selecao>
        </Campo>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <BotaoEnviar pendente="Registrando…">Registrar feedback</BotaoEnviar>
        {estado.ok && <span role="status" className="text-[13px] text-ok">{estado.ok}</span>}
      </div>
      {estado.erro && <Aviso>{estado.erro}</Aviso>}
    </form>
  );
}
