import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { sessao } from "@/lib/sessao";
import { pessoasDaEmpresa } from "@/lib/dados";
import { salvarEtapasVaga } from "@/actions/vagas";
import { Aviso, Cartao, Etiqueta } from "@/components/ui";
import { EditorEtapas, type Etapa } from "@/components/app/EditorEtapas";
import { dataCurta, dataHora, faixaSalarial, haQuantoTempo, MODELO_TRABALHO, PRIORIDADE, STATUS_VAGA, type StatusVaga } from "@/lib/formato";
import { AcoesStatus } from "./AcoesStatus";

export async function generateMetadata({ params }: PageProps<"/vagas/[id]">): Promise<Metadata> {
  const s = await sessao();
  const { id } = await params;
  const { data } = await s.supabase.from("vagas").select("titulo").eq("id", id).maybeSingle();
  return { title: data?.titulo ?? "Vaga" };
}

const ACAO_EVENTO: Record<string, (d: Record<string, string>) => string> = {
  criada: (d) => (d.status === "rascunho" ? "Vaga criada como rascunho" : "Vaga criada e aberta"),
  editada: () => "Dados da vaga editados",
  status_alterado: (d) => `Status: ${STATUS_VAGA[d.de as StatusVaga]?.nome ?? d.de} → ${STATUS_VAGA[d.para as StatusVaga]?.nome ?? d.para}`,
};

export default async function Vaga({ params, searchParams }: PageProps<"/vagas/[id]">) {
  const s = await sessao();
  const { id } = await params;
  const p = await searchParams;
  const equipe = s.atual.papel !== "gestor";
  const { data: v } = await s.supabase
    .from("vagas")
    .select("*, clientes(id, nome)")
    .eq("id", id).eq("empresa_id", s.atual.empresa_id).maybeSingle();
  if (!v) notFound();

  const [{ data: etapas }, { data: porEtapa }, { data: eventos }, pessoas] = await Promise.all([
    s.supabase.from("etapas_vaga").select("id, nome, tipo, prazo_retorno_dias").eq("vaga_id", id).order("ordem"),
    s.supabase.from("candidaturas").select("etapa_id").eq("vaga_id", id),
    s.supabase.from("eventos").select("id, acao, dados, ator_id, criado_em").eq("vaga_id", id).eq("entidade", "vaga").order("criado_em", { ascending: false }).limit(20),
    pessoasDaEmpresa(),
  ]);
  const nome = new Map(pessoas.map((x) => [x.id, x.nome]));
  const contagem: Record<string, number> = {};
  for (const c of porEtapa ?? []) if (c.etapa_id) contagem[c.etapa_id] = (contagem[c.etapa_id] ?? 0) + 1;
  const total = porEtapa?.length ?? 0;
  const cliente = v.clientes as unknown as { id: string; nome: string } | null;
  const st = STATUS_VAGA[v.status as StatusVaga];
  const salario = faixaSalarial(v.salario_min, v.salario_max);
  const gestor = v.gestor_id ? nome.get(v.gestor_id) ?? "—" : v.gestor_nome ? `${v.gestor_nome} (sem acesso)` : null;

  const dado = (rotulo: string, valor: React.ReactNode) => (
    <div className="grid gap-0.5">
      <dt className="text-[12px] font-semibold uppercase tracking-wide text-suave">{rotulo}</dt>
      <dd className="text-[14px]">{valor}</dd>
    </div>
  );

  return (
    <>
      <nav aria-label="Trilha" className="mb-3 text-[13px] text-suave">
        <Link href="/vagas" className="hover:text-tinta">{equipe ? "Vagas" : "Minhas vagas"}</Link>
        {cliente && equipe && <> / <Link href={`/clientes/${cliente.id}`} className="hover:text-tinta">{cliente.nome}</Link></>}
      </nav>

      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="mb-2 flex flex-wrap gap-1.5">
            <Etiqueta tom={st.tom}>{st.nome}</Etiqueta>
            {v.prioridade === "alta" && <Etiqueta tom="atraso">{PRIORIDADE.alta.nome}</Etiqueta>}
          </div>
          <h1 className="text-[26px] font-bold tracking-[-0.02em]">{v.titulo}</h1>
          <p className="mt-1 text-[14px] text-suave">
            {[cliente?.nome, MODELO_TRABALHO[v.modelo_trabalho as keyof typeof MODELO_TRABALHO], v.localizacao].filter(Boolean).join(" · ")}
          </p>
        </div>
        {equipe && (
          <div className="flex flex-wrap items-start gap-2">
            <Link href={`/vagas/${id}/editar`} className="inline-flex min-h-10 items-center rounded-lg border border-linha bg-cartao px-4 text-[13.5px] font-semibold hover:bg-claro">Editar</Link>
          </div>
        )}
      </div>

      <div className="grid gap-4">
        {p.criada === "aberta" && <Aviso tom="ok">Vaga criada e aberta. O próximo passo é adicionar candidatos.</Aviso>}
        {p.criada === "rascunho" && <Aviso tom="pri">Rascunho salvo. Abra a vaga quando ela estiver pronta para receber candidatos.</Aviso>}
        {p.salva && <Aviso tom="ok">Alterações salvas.</Aviso>}

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="grid content-start gap-4">
            <Cartao>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-linha px-6 py-4">
                <h2 className="text-[17px] font-bold">Funil</h2>
                <span className="text-[13px] text-suave">{total === 0 ? "Nenhum candidato ainda" : `${total} no total`}</span>
              </div>
              <ol className="grid grid-cols-2 gap-px bg-linha sm:grid-cols-3 xl:grid-cols-4">
                {(etapas ?? []).map((e) => (
                  <li key={e.id} className="bg-cartao px-4 py-3.5">
                    <div className="truncate text-[12.5px] font-semibold text-suave">{e.nome}</div>
                    <div className="mt-0.5 text-[22px] font-bold">{contagem[e.id] ?? 0}</div>
                    <div className="text-[11.5px] text-suave">retorno em até {e.prazo_retorno_dias}d</div>
                  </li>
                ))}
              </ol>
              {total === 0 && (
                <p className="border-t border-linha px-6 py-4 text-[13px] text-suave">
                  O cadastro de candidatos nesta vaga é a próxima parte a ser liberada no Retorno.
                </p>
              )}
            </Cartao>

            {(v.descricao || (v.criterios as string[]).length > 0) && (
              <Cartao className="grid gap-5 p-6">
                {(v.criterios as string[]).length > 0 && (
                  <div>
                    <h2 className="text-[15px] font-bold">Critérios de avaliação</h2>
                    <ul className="mt-2 flex flex-wrap gap-2">
                      {(v.criterios as string[]).map((c) => <li key={c} className="rounded-md bg-claro px-2.5 py-1 text-[13px]">{c}</li>)}
                    </ul>
                  </div>
                )}
                {v.descricao && (
                  <div>
                    <h2 className="text-[15px] font-bold">Descrição</h2>
                    <p className="mt-2 whitespace-pre-line text-[14px] leading-relaxed">{v.descricao}</p>
                  </div>
                )}
              </Cartao>
            )}

            {equipe && (
              <EditorEtapas
                key={(etapas ?? []).map((e) => e.id + e.nome + e.prazo_retorno_dias).join()}
                inicial={(etapas ?? []) as Etapa[]}
                salvar={salvarEtapasVaga}
                titulo="Etapas desta vaga"
                descricao="Ajustes aqui valem só para esta vaga. Etapas com candidatos não podem ser removidas."
                extras={{ vaga_id: id }}
                candidatos={contagem}
              />
            )}
          </div>

          <div className="grid content-start gap-4">
            {equipe && (
              <Cartao className="p-5">
                <h2 className="mb-3 text-[15px] font-bold">Situação da vaga</h2>
                <AcoesStatus id={id} status={v.status} />
              </Cartao>
            )}
            <Cartao className="p-5">
              <dl className="grid gap-4">
                {dado("Recrutadora responsável", v.responsavel_id ? nome.get(v.responsavel_id) ?? "—" : <span className="text-suave">Ninguém definido</span>)}
                {dado("Gestor", gestor ?? <span className="text-suave">Ninguém definido</span>)}
                {salario && dado("Salário", salario)}
                {v.status !== "rascunho" && dado("Aberta", `${dataCurta(v.aberta_em)} (${haQuantoTempo(v.aberta_em)})`)}
                {v.encerrada_em && dado("Encerrada", dataCurta(v.encerrada_em))}
              </dl>
            </Cartao>
            <Cartao className="p-5">
              <h2 className="mb-3 text-[15px] font-bold">Histórico</h2>
              {(eventos ?? []).length === 0 ? <p className="text-[13px] text-suave">Nada registrado ainda.</p> : (
                <ol className="grid gap-3">
                  {(eventos ?? []).map((e) => (
                    <li key={e.id} className="border-l-2 border-linha pl-3">
                      <div className="text-[13.5px]">{ACAO_EVENTO[e.acao]?.(e.dados as Record<string, string>) ?? e.acao}</div>
                      <div className="text-[12px] text-suave">{dataHora(e.criado_em)}{e.ator_id && ` · ${nome.get(e.ator_id) ?? "alguém"}`}</div>
                    </li>
                  ))}
                </ol>
              )}
            </Cartao>
          </div>
        </div>
      </div>
    </>
  );
}
