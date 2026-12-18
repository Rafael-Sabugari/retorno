"use client";
import Link from "next/link";
import { useActionState, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { salvarVaga, type EstadoVaga } from "@/actions/vagas";
import { Aviso, Botao, Campo, Cartao, Entrada, Selecao, Texto, cx } from "@/components/ui";
import { BotaoEnviar } from "@/components/app/BotaoEnviar";

export type VagaForm = {
  id?: string;
  titulo: string;
  cliente_id: string | null;
  localizacao: string;
  modelo_trabalho: "remoto" | "hibrido" | "presencial";
  prioridade: "alta" | "media" | "baixa";
  descricao: string;
  criterios: string[];
  salario_min: number | null;
  salario_max: number | null;
  responsavel_id: string | null;
  gestor_id: string | null;
  gestor_nome: string | null;
};
type Pessoa = { id: string; nome: string; papel: string };

const PASSOS = ["Informações básicas", "Descrição e critérios", "Pessoas e etapas"];

export function FormVaga({ inicial, clientes, pessoas, consultoria, etapas, voltar }: {
  inicial: VagaForm; clientes: { id: string; nome: string }[]; pessoas: Pessoa[]; consultoria: boolean;
  etapas: { nome: string; prazo_retorno_dias: number }[]; voltar: string;
}) {
  const [estado, acao] = useActionState<EstadoVaga, FormData>(salvarVaga, {});
  const [passo, setPasso] = useState(1);
  const [gestor, setGestor] = useState(inicial.gestor_id ?? (inicial.gestor_nome ? "externo" : ""));
  const form = useRef<HTMLFormElement>(null);
  const titulo = useRef<HTMLHeadingElement>(null);
  const edicao = Boolean(inicial.id);

  // Se o servidor apontar erro em outro passo, leva a pessoa até lá.
  const [estadoVisto, setEstadoVisto] = useState(estado);
  if (estado !== estadoVisto) {
    setEstadoVisto(estado);
    if (estado.passo) setPasso(estado.passo);
  }

  const irPara = (n: number) => {
    // Só avança se os campos visíveis estiverem válidos.
    if (n > passo) {
      const invalidos = [...(form.current?.querySelectorAll<HTMLInputElement>(`[data-passo="${passo}"] :is(input,select,textarea)`) ?? [])].filter((c) => !c.checkValidity());
      if (invalidos.length) { invalidos[0].reportValidity(); return; }
    }
    setPasso(n);
    requestAnimationFrame(() => titulo.current?.focus());
  };

  const recrutadoras = pessoas.filter((p) => p.papel !== "gestor");
  const gestores = pessoas.filter((p) => p.papel === "gestor");
  const outros = pessoas.filter((p) => p.papel !== "gestor");

  return (
    <form ref={form} action={acao} noValidate className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[220px_minmax(0,1fr)]">
      <input type="hidden" name="id" value={inicial.id ?? ""} />
      <nav aria-label="Passos" className="lg:sticky lg:top-24 lg:self-start">
        <ol className="flex gap-2 overflow-x-auto lg:grid">
          {PASSOS.map((p, i) => {
            const n = i + 1, atual = n === passo, feito = n < passo;
            return (
              <li key={p} className="shrink-0">
                <button type="button" onClick={() => (n < passo || edicao ? irPara(n) : n === passo + 1 && irPara(n))} aria-current={atual ? "step" : undefined}
                  className={cx("flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-[13.5px]", atual ? "bg-pri-claro font-semibold text-pri" : "text-suave hover:bg-claro")}>
                  <span className={cx("grid h-7 w-7 shrink-0 place-items-center rounded-full text-[12px] font-bold", atual ? "bg-pri text-white" : feito ? "bg-ok-claro text-ok" : "bg-claro")}>{feito ? "✓" : n}</span>
                  {p}
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      <div className="grid gap-4">
        <Cartao className="p-6">
          <h2 ref={titulo} tabIndex={-1} className="mb-5 text-[17px] font-bold outline-none">{PASSOS[passo - 1]}</h2>

          <div data-passo="1" className={cx("grid gap-4 sm:grid-cols-2", passo !== 1 && "hidden")}>
            <div className="sm:col-span-2">
              <Campo rotulo="Título da vaga" obrigatorio ajuda="Como os candidatos vão reconhecer a vaga. Ex.: Analista Financeiro Pleno">
                <Entrada name="titulo" defaultValue={inicial.titulo} required minLength={2} maxLength={160} autoFocus={!edicao} />
              </Campo>
            </div>
            {consultoria && (
              <Campo rotulo="Cliente" ajuda={clientes.length ? undefined : "Nenhum cliente cadastrado ainda. Você pode cadastrar em Clientes e ligar depois."}>
                <Selecao name="cliente_id" defaultValue={inicial.cliente_id ?? ""}>
                  <option value="">Vaga interna (sem cliente)</option>
                  {clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                </Selecao>
              </Campo>
            )}
            <Campo rotulo="Localização" ajuda="Cidade/UF, ou deixe em branco se for 100% remoto.">
              <Entrada name="localizacao" defaultValue={inicial.localizacao} maxLength={120} placeholder="São Paulo, SP" />
            </Campo>
            <Campo rotulo="Modelo de trabalho">
              <Selecao name="modelo_trabalho" defaultValue={inicial.modelo_trabalho}>
                <option value="remoto">Remoto</option>
                <option value="hibrido">Híbrido</option>
                <option value="presencial">Presencial</option>
              </Selecao>
            </Campo>
            <Campo rotulo="Prioridade">
              <Selecao name="prioridade" defaultValue={inicial.prioridade}>
                <option value="alta">Alta</option>
                <option value="media">Média</option>
                <option value="baixa">Baixa</option>
              </Selecao>
            </Campo>
          </div>

          <div data-passo="2" className={cx("grid gap-4 sm:grid-cols-2", passo !== 2 && "hidden")}>
            <div className="sm:col-span-2">
              <Campo rotulo="Descrição" ajuda="Atividades, requisitos e benefícios. Uso interno por enquanto.">
                <Texto name="descricao" defaultValue={inicial.descricao} rows={7} maxLength={8000} />
              </Campo>
            </div>
            <div className="sm:col-span-2">
              <Campo rotulo="Critérios de avaliação" ajuda="Um por linha. Eles guiam entrevistas e feedbacks — o Retorno não pontua candidatos automaticamente.">
                <Texto name="criterios" defaultValue={inicial.criterios.join("\n")} rows={5} placeholder={"Excel avançado\nExperiência com fechamento contábil\nComunicação com outras áreas"} />
              </Campo>
            </div>
            <Campo rotulo="Salário mínimo (R$)">
              <Entrada name="salario_min" inputMode="numeric" defaultValue={inicial.salario_min ?? ""} placeholder="5.000" pattern="[0-9.,\s]*" />
            </Campo>
            <Campo rotulo="Salário máximo (R$)">
              <Entrada name="salario_max" inputMode="numeric" defaultValue={inicial.salario_max ?? ""} placeholder="7.000" pattern="[0-9.,\s]*" />
            </Campo>
          </div>

          <div data-passo="3" className={cx("grid gap-4 sm:grid-cols-2", passo !== 3 && "hidden")}>
            <Campo rotulo="Recrutadora responsável">
              <Selecao name="responsavel_id" defaultValue={inicial.responsavel_id ?? ""}>
                <option value="">Ninguém por enquanto</option>
                {recrutadoras.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
              </Selecao>
            </Campo>
            <Campo rotulo="Gestor da vaga" ajuda={gestor === "" ? "Gestores com acesso veem só as vagas deles e registram feedbacks." : undefined}>
              <Selecao name="gestor" value={gestor} onChange={(e) => setGestor(e.target.value)}>
                <option value="">Sem gestor definido</option>
                {gestores.length > 0 && <optgroup label="Gestores com acesso">{gestores.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</optgroup>}
                {outros.length > 0 && <optgroup label="Equipe">{outros.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</optgroup>}
                <option value="externo">Gestor sem acesso ao Retorno…</option>
              </Selecao>
            </Campo>
            {gestor === "externo" && (
              <div className="sm:col-span-2">
                <Campo rotulo="Nome do gestor" obrigatorio ajuda="Só o nome, para você saber quem decide. Ele não terá acesso.">
                  <Entrada name="gestor_nome" defaultValue={inicial.gestor_nome ?? ""} maxLength={120} required />
                </Campo>
              </div>
            )}
            {!edicao && (
              <div className="sm:col-span-2 rounded-lg bg-claro p-4">
                <div className="text-[13.5px] font-semibold">Etapas desta vaga</div>
                <p className="mt-0.5 text-[12.5px] text-suave">Copiadas do processo padrão da empresa. Depois de criar, você pode ajustar só nesta vaga.</p>
                <ol className="mt-3 flex flex-wrap gap-2">
                  {etapas.map((e, i) => (
                    <li key={e.nome + i} className="rounded-md border border-linha bg-cartao px-2.5 py-1 text-[12.5px]">
                      <span className="font-semibold">{e.nome}</span> <span className="text-suave">· retorno em {e.prazo_retorno_dias}d</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </div>
        </Cartao>

        {estado.erro && <Aviso>{estado.erro}</Aviso>}

        <div className="flex flex-wrap items-center gap-2">
          {passo > 1 ? <Botao type="button" onClick={() => irPara(passo - 1)}>← Voltar</Botao> : <Link href={voltar} className="inline-flex min-h-10 items-center rounded-lg px-4 text-[13.5px] font-semibold hover:bg-claro">Cancelar</Link>}
          <span className="flex-1" />
          {edicao && passo < 3 && <BotaoEnviar variante="secundario" pendente="Salvando…">Salvar alterações</BotaoEnviar>}
          {passo < 3 ? (
            <Botao type="button" variante={edicao ? "secundario" : "primario"} onClick={() => irPara(passo + 1)}>Continuar →</Botao>
          ) : edicao ? (
            <BotaoEnviar pendente="Salvando…">Salvar alterações</BotaoEnviar>
          ) : (
            <BotoesCriar />
          )}
        </div>
      </div>
    </form>
  );
}

function BotoesCriar() {
  const { pending, data } = useFormStatus();
  const qual = data?.get("acao");
  return (
    <>
      <Botao type="submit" name="acao" value="rascunho" disabled={pending}>{pending && qual === "rascunho" ? "Salvando…" : "Salvar rascunho"}</Botao>
      <Botao type="submit" name="acao" value="publicar" variante="primario" disabled={pending}>{pending && qual === "publicar" ? "Abrindo…" : "Abrir vaga"}</Botao>
    </>
  );
}
