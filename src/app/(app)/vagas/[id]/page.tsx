import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { sessao } from "@/lib/sessao";
import { pessoasDaEmpresa } from "@/lib/dados";
import { salvarEtapasVaga } from "@/actions/vagas";
import { Aviso, Cartao, Etiqueta } from "@/components/ui";
import { EditorEtapas, type Etapa } from "@/components/app/EditorEtapas";
import { dataCurta, dataHora, faixaSalarial, haQuantoTempo, MODELO_TRABALHO, prazoRelativo, PRIORIDADE, situacaoEtapa, STATUS_CANDIDATURA, STATUS_VAGA, type StatusCandidatura, type StatusVaga } from "@/lib/formato";
import { MoverEtapa } from "@/components/app/MoverEtapa";
import { ItemPendencia, NovaPendencia } from "@/components/app/Pendencias";
import { carregarPendencias } from "@/lib/pendencias";
import { empresaAtual } from "@/lib/dados";
import { CartaoLink } from "@/components/app/CartaoLink";
import { criarLinkCliente } from "@/actions/links";
import { AcoesStatus } from "./AcoesStatus";
import { Divulgacao } from "./Divulgacao";
import { env } from "@/lib/env";
import { LinkLinkedin } from "@/components/app/LinkedIn";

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

  const [{ data: etapas }, { data: cands }, { data: eventos }, pessoas] = await Promise.all([
    s.supabase.from("etapas_vaga").select("id, nome, tipo, prazo_retorno_dias").eq("vaga_id", id).order("ordem"),
    s.supabase.from("candidaturas").select("id, etapa_id, etapa_desde, status, candidatos(nome, linkedin, origem)").eq("vaga_id", id).order("etapa_desde"),
    s.supabase.from("eventos").select("id, acao, dados, ator_id, criado_em").eq("vaga_id", id).eq("entidade", "vaga").order("criado_em", { ascending: false }).limit(20),
    pessoasDaEmpresa(),
  ]);
  const { data: prom } = await s.supabase.from("retornos").select("candidatura_id, prometido_para, comunicado_em").eq("vaga_id", id).not("prometido_para", "is", null);
  const prometido = new Map((prom ?? []).map((r) => [r.candidatura_id as string, r as { prometido_para: string; comunicado_em: string | null }]));
  const [pendTodas, empresa, { data: linkCliente }] = await Promise.all([
    carregarPendencias(), empresaAtual(),
    equipe ? s.supabase.from("acessos_externos").select("id, criado_em, ultimo_acesso_em, expira_em, rotulo").eq("vaga_id", id).eq("tipo", "cliente").is("revogado_em", null).gt("expira_em", new Date().toISOString()).order("criado_em", { ascending: false }).limit(1).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const pendencias = pendTodas.filter((x) => x.contexto?.href === `/vagas/${id}` || (x.contexto && (cands ?? []).some((c) => x.contexto!.href === `/candidaturas/${c.id}`)));
  const nome = new Map(pessoas.map((x) => [x.id, x.nome]));
  const contagem: Record<string, number> = {};
  for (const c of cands ?? []) if (c.etapa_id) contagem[c.etapa_id] = (contagem[c.etapa_id] ?? 0) + 1;
  const total = cands?.length ?? 0;
  const prazoDe = new Map((etapas ?? []).map((e) => [e.id, e]));
  const atrasados = (cands ?? []).filter((c) => { const e = c.etapa_id && prazoDe.get(c.etapa_id); return e && e.tipo === "ativo" && situacaoEtapa(c.etapa_desde, e.prazo_retorno_dias).atrasado; }).length;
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

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
        {p.criada === "aberta" && <Aviso tom="ok">Vaga criada e aberta. O próximo passo é adicionar candidatos.</Aviso>}
        {p.criada === "rascunho" && <Aviso tom="pri">Rascunho salvo. Abra a vaga quando ela estiver pronta para receber candidatos.</Aviso>}
        {p.salva && <Aviso tom="ok">Alterações salvas.</Aviso>}

        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="grid min-w-0 content-start gap-4">
            <Cartao>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-linha px-6 py-4">
                <div>
                  <h2 className="text-[17px] font-bold">Candidatos</h2>
                  <p className="text-[13px] text-suave">{total === 0 ? "Nenhum candidato ainda" : `${total} no total${atrasados ? ` · ${atrasados} passaram do prazo de retorno da etapa` : ""}`}</p>
                </div>
                {equipe && v.status !== "arquivada" && (
                  <div className="flex flex-wrap gap-2">
                    <Link href={`/vagas/${id}/importar`} className="inline-flex min-h-10 items-center rounded-lg border border-linha bg-cartao px-3 text-[13.5px] font-semibold hover:bg-claro">Importar planilha</Link>
                    <Link href={`/vagas/${id}/candidatos/novo`} className="inline-flex min-h-10 items-center rounded-lg border border-pri bg-pri px-3 text-[13.5px] font-semibold text-white hover:bg-pri-escuro">+ Adicionar candidato</Link>
                  </div>
                )}
              </div>
              <div className="overflow-x-auto">
                <ol className="flex min-w-max gap-3 p-4" aria-label="Etapas da vaga">
                  {(etapas ?? []).map((e) => {
                    const lista = (cands ?? []).filter((c) => c.etapa_id === e.id);
                    return (
                      <li key={e.id} className="w-[250px] shrink-0 rounded-lg bg-claro p-2.5">
                        <div className="mb-2 flex items-baseline justify-between gap-2 px-1">
                          <h3 className="truncate text-[13px] font-bold">{e.nome}</h3>
                          <span className="text-[12px] font-semibold text-suave">{lista.length}</span>
                        </div>
                        {e.tipo === "ativo" && <div className="mb-2 px-1 text-[11.5px] text-suave">Retorno em até {e.prazo_retorno_dias} dia{e.prazo_retorno_dias === 1 ? "" : "s"}</div>}
                        <ul className="grid gap-2">
                          {lista.length === 0 && <li className="rounded-md border border-dashed border-linha px-3 py-4 text-center text-[12px] text-suave">Vazio</li>}
                          {lista.map((c) => {
                            const cand = c.candidatos as unknown as { nome: string; linkedin: string | null; origem: string } | null;
                            const sit = situacaoEtapa(c.etapa_desde, e.prazo_retorno_dias);
                            const alerta = e.tipo === "ativo" && sit.atrasado;
                            return (
                              <li key={c.id} className={`rounded-md border bg-cartao p-2.5 shadow-[0_1px_2px_rgba(16,24,40,.05)] ${alerta ? "border-atraso/40" : "border-linha"}`}>
                                <div className="flex items-center gap-1.5">
                                  <Link href={`/candidaturas/${c.id}`} className="min-w-0 flex-1 truncate text-[13.5px] font-semibold hover:text-pri">{cand?.nome ?? "Candidato"}</Link>
                                  <LinkLinkedin url={cand?.linkedin} nome={cand?.nome ?? "candidato"} />
                                </div>
                                <div className={`mb-1.5 text-[11.5px] ${alerta ? "font-semibold text-atraso" : "text-suave"}`}>
                                  {e.tipo !== "ativo" ? STATUS_CANDIDATURA[c.status as StatusCandidatura]?.nome : sit.dias === 0 ? "Entrou hoje" : `${sit.dias} dia${sit.dias === 1 ? "" : "s"} nesta etapa${alerta ? " · prazo vencido" : ""}`}
                                </div>
                                {(() => {
                                  const pr = prometido.get(c.id);
                                  if (pr) { const r = prazoRelativo(pr.prometido_para); return <div className="mb-1.5"><Etiqueta tom={r.tom}>Retorno {r.texto}</Etiqueta></div>; }
                                  return e.tipo === "ativo" ? <div className="mb-1.5 text-[11.5px] text-atencao">Sem prazo combinado</div> : null;
                                })()}
                                {equipe && <MoverEtapa compacto id={c.id} atual={c.etapa_id} etapas={etapas ?? []} nome={cand?.nome ?? "candidato"} />}
                              </li>
                            );
                          })}
                        </ul>
                      </li>
                    );
                  })}
                </ol>
              </div>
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

          <div className="grid min-w-0 content-start gap-4">
            {(equipe || pendencias.length > 0) && (
              <Cartao>
                <h2 className="border-b border-linha px-5 py-4 text-[15px] font-bold">Pendências {pendencias.length > 0 && <span className="text-suave">({pendencias.length})</span>}</h2>
                {pendencias.length > 0 && (
                  <ul className="divide-y divide-linha border-b border-linha">
                    {pendencias.map((x) => <ItemPendencia key={x.id} p={x.contexto?.href === `/vagas/${id}` ? { ...x, contexto: null } : x} podeResolver={equipe || x.aguardando === "gestor"} podeCancelar={equipe} />)}
                  </ul>
                )}
                {equipe && <div className="p-5"><NovaPendencia vagaId={id} pessoas={pessoas} consultoria={empresa.modo_consultoria || Boolean(cliente)} /></div>}
              </Cartao>
            )}
            {equipe && (
              <Cartao className="p-5">
                <h2 className="mb-3 text-[15px] font-bold">Divulgação</h2>
                <Divulgacao vagaId={id} slug={v.slug} aberta={v.status === "aberta"} base={env.siteUrl()}
                  inicial={{ publica: v.publica, mostrar_salario: v.mostrar_salario, mostrar_cliente: v.mostrar_cliente }}
                  temCliente={Boolean(cliente)} temSalario={Boolean(salario)} />
              </Cartao>
            )}
            {equipe && (empresa.modo_consultoria || cliente) && (
              <Cartao className="p-5">
                <h2 className="mb-2 text-[15px] font-bold">Portal do cliente</h2>
                <CartaoLink ativo={linkCliente} gerar={criarLinkCliente.bind(null, id)} pedirRotulo="Para quem é o link (opcional)"
                  explicacao="Link sem login para o cliente acompanhar esta vaga, ver os candidatos depois da triagem, dar parecer e responder pendências que aguardam por ele. Notas internas nunca aparecem." />
              </Cartao>
            )}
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
