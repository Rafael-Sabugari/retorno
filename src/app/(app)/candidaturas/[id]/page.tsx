import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { sessao } from "@/lib/sessao";
import { pessoasDaEmpresa } from "@/lib/dados";
import { Aviso, Cartao, Etiqueta } from "@/components/ui";
import { MoverEtapa } from "@/components/app/MoverEtapa";
import { dataExtenso, dataHora, dataLonga, haQuantoTempo, ORIGEM, RECOMENDACAO, situacaoEtapa, STATUS_CANDIDATURA, type StatusCandidatura } from "@/lib/formato";
import { AcoesCandidatura, FormFeedback, FormNota } from "./Componentes";
import { CartaoRetorno } from "./CartaoRetorno";
import { CANAIS, type Canal } from "@/lib/modelos";
import { ListaMensagens, NovaMensagem } from "./Mensagens";
import { Conversa } from "./Conversa";
import { empresaAtual } from "@/lib/dados";
import { carregarPendencias } from "@/lib/pendencias";
import { ItemPendencia, NovaPendencia } from "@/components/app/Pendencias";
import { CartaoLink } from "@/components/app/CartaoLink";
import { LinkLinkedin, urlLinkedin } from "@/components/app/LinkedIn";
import { criarLinkCandidato } from "@/actions/links";

export const metadata: Metadata = { title: "Candidato na vaga" };

type Evento = { id: number; acao: string; entidade: string; dados: Record<string, string | null>; ator_id: string | null; criado_em: string };

function descrever(e: Evento) {
  const d = e.dados;
  switch (e.acao) {
    case "criada": return d.etapa_nome ? `Entrou na vaga, na etapa ${d.etapa_nome}` : "Entrou na vaga";
    case "etapa_alterada": return `Mudou de etapa: ${d.de_nome ?? "—"} → ${d.para_nome ?? "—"}`;
    case "status_alterado": return `Situação: ${STATUS_CANDIDATURA[d.de as StatusCandidatura]?.nome ?? d.de} → ${STATUS_CANDIDATURA[d.para as StatusCandidatura]?.nome ?? d.para}${d.motivo ? ` (${d.motivo})` : ""}`;
    case "nota_adicionada": return "Nota interna adicionada";
    case "feedback_registrado": return "Feedback registrado";
    case "entrevista_agendada": return "Entrevista agendada";
    case "mensagem_preparada": return `Mensagem preparada (${CANAIS[d.canal as Canal] ?? d.canal})`;
    case "mensagem_copiada": return "Texto da mensagem copiado";
    case "mensagem_aberta": return `Mensagem aberta no ${CANAIS[d.canal as Canal] ?? "app"}`;
    case "mensagem_enviada": return `Mensagem enviada por ${CANAIS[d.canal as Canal] ?? d.canal} (confirmado)`;
    case "mensagem_descartada": return "Mensagem descartada";
    case "mensagem_recebida": return "Candidato respondeu na conversa";
    case "pendencia_criada": return `Pendência registrada: ${d.motivo}`;
    case "pendencia_resolvida": return `Pendência resolvida: ${d.motivo}`;
    case "pendencia_cancelada": return `Pendência cancelada: ${d.motivo}`;
    case "pendencia_aberta": return `Pendência reaberta: ${d.motivo}`;
    case "prazo_definido": return `Prazo de retorno combinado: ${d.prometido_para ? dataExtenso(d.prometido_para) : "—"}`;
    case "prazo_remarcado": return `Prazo remarcado para ${d.prometido_para ? dataExtenso(d.prometido_para) : "—"}${d.motivo ? ` — ${d.motivo}` : ""}`;
    case "prazo_comunicado": return "Prazo informado ao candidato";
    case "prazo_cumprido": return "Retorno dado dentro do combinado";
    case "prazo_aberto": return "Retorno marcado como pendente de novo";
    case "prazo_cancelado": return "Prazo cancelado";
    default: return e.acao.replace(/_/g, " ");
  }
}

export default async function Candidatura({ params, searchParams }: PageProps<"/candidaturas/[id]">) {
  const s = await sessao();
  const { id } = await params;
  const p = await searchParams;
  const equipe = s.atual.papel !== "gestor";
  const { data: c } = await s.supabase
    .from("candidaturas")
    .select("id, vaga_id, etapa_id, etapa_desde, status, motivo_saida, criado_em, candidatos(id, nome, email, telefone, linkedin, cidade, origem), vagas(id, titulo, criterios, status, clientes(nome))")
    .eq("id", id).eq("empresa_id", s.atual.empresa_id).maybeSingle();
  if (!c) notFound();
  const cand = c.candidatos as unknown as { id: string; nome: string; email: string | null; telefone: string | null; linkedin: string | null; cidade: string | null; origem: string };
  const vaga = c.vagas as unknown as { id: string; titulo: string; criterios: string[]; status: string; clientes: { nome: string } | null };

  const [{ data: etapas }, { data: feedbacks }, { data: notas }, { data: eventos }, { data: outras }, pessoas, { data: comps }] = await Promise.all([
    s.supabase.from("etapas_vaga").select("id, nome, tipo, prazo_retorno_dias").eq("vaga_id", c.vaga_id).order("ordem"),
    s.supabase.from("feedbacks").select("id, autor_id, autor_externo, recomendacao, texto, visibilidade, criado_em").eq("candidatura_id", id).order("criado_em", { ascending: false }),
    equipe ? s.supabase.from("notas").select("id, autor_id, texto, criado_em").eq("candidatura_id", id).order("criado_em", { ascending: false }) : Promise.resolve({ data: [] as { id: string; autor_id: string | null; texto: string; criado_em: string }[] }),
    s.supabase.from("eventos").select("id, acao, entidade, dados, ator_id, criado_em").eq("candidatura_id", id).order("criado_em", { ascending: false }).limit(50),
    equipe ? s.supabase.from("candidaturas").select("id, status, vagas(titulo)").eq("candidato_id", cand.id).neq("id", id) : Promise.resolve({ data: [] }),
    pessoasDaEmpresa(),
    s.supabase.from("compromissos_resposta").select("id, prometido_para, comunicado_em, status, cumprido_em").eq("candidatura_id", id).in("status", ["aberto", "cumprido"]).order("criado_em", { ascending: false }).limit(5),
  ]);
  const [{ data: modelos }, { data: msgs }, empresa] = equipe
    ? await Promise.all([
        s.supabase.from("modelos_mensagem").select("id, nome, assunto, corpo").eq("empresa_id", s.atual.empresa_id).order("criado_em"),
        s.supabase.from("mensagens").select("id, canal, assunto, texto, estado, criado_em, confirmada_em, confirmada_por, direcao, lida_em").eq("candidatura_id", id).order("criado_em", { ascending: false }),
        empresaAtual(),
      ])
    : [{ data: [] }, { data: [] }, null];
  const pendencias = await carregarPendencias({ candidatura_id: id });
  const { data: linkAtivo } = equipe
    ? await s.supabase.from("acessos_externos").select("id, criado_em, ultimo_acesso_em, expira_em, rotulo").eq("candidatura_id", id).eq("tipo", "candidato").is("revogado_em", null).gt("expira_em", new Date().toISOString()).order("criado_em", { ascending: false }).limit(1).maybeSingle()
    : { data: null };
  const aberto = (comps ?? []).find((x) => x.status === "aberto") ?? null;
  const ultimoCumprido = (comps ?? []).find((x) => x.status === "cumprido") ?? null;
  const nome = new Map(pessoas.map((x) => [x.id, x.nome]));
  const etapa = (etapas ?? []).find((e) => e.id === c.etapa_id);
  const sit = etapa ? situacaoEtapa(c.etapa_desde, etapa.prazo_retorno_dias) : null;
  const st = STATUS_CANDIDATURA[c.status as StatusCandidatura];
  const valores = {
    nome: cand.nome.split(" ")[0], nome_completo: cand.nome, vaga: vaga.titulo, etapa: etapa?.nome,
    prazo: aberto ? dataLonga(aberto.prometido_para) : undefined, empresa: vaga.clientes?.nome ?? empresa?.nome, recrutadora: s.nome,
  };
  const mensagens = (msgs ?? []).filter((m) => m.canal !== "portal").map((m) => ({ ...m, confirmada_por_nome: m.confirmada_por ? nome.get(m.confirmada_por) ?? null : null }));
  const conversa = (msgs ?? []).filter((m) => m.canal === "portal" && m.estado === "enviada").reverse().map((m) => ({
    id: m.id, texto: m.texto, em: m.confirmada_em ?? m.criado_em, entrada: m.direcao === "entrada", lida: Boolean(m.lida_em),
    autor: m.confirmada_por ? (nome.get(m.confirmada_por) ?? "").split(" ")[0] || null : null,
  }));
  const naoLidas = conversa.filter((m) => m.entrada && !m.lida).length;

  return (
    <>
      <nav aria-label="Trilha" className="mb-3 text-[13px] text-suave">
        <Link href={`/vagas/${vaga.id}`} className="hover:text-tinta">{vaga.titulo}</Link>
      </nav>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-center gap-4">
          <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-pri-claro text-[18px] font-bold text-pri">{cand.nome.split(/\s+/).map((x) => x[0]).slice(0, 2).join("").toUpperCase()}</span>
          <div className="min-w-0">
            <h1 className="flex items-center gap-2 text-[24px] font-bold tracking-[-0.02em]">{cand.nome} <LinkLinkedin url={cand.linkedin} nome={cand.nome} /></h1>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-[13.5px] text-suave">
              <Etiqueta tom={st.tom}>{st.nome}</Etiqueta>
              {etapa && <span>Etapa: <strong className="text-tinta">{etapa.nome}</strong></span>}
              {etapa?.tipo === "ativo" && sit && <span className={sit.atrasado ? "font-semibold text-atraso" : ""}>· há {sit.dias} dia{sit.dias === 1 ? "" : "s"} (prazo: {etapa.prazo_retorno_dias})</span>}
            </div>
          </div>
        </div>
        {equipe && <Link href={`/candidatos/${cand.id}`} className="inline-flex min-h-10 items-center rounded-lg border border-linha bg-cartao px-4 text-[13.5px] font-semibold hover:bg-claro">Perfil completo</Link>}
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
        {p.novo === "1" && <Aviso tom="ok">{cand.nome} foi adicionado(a) à vaga.</Aviso>}
        {p.novo === "existente" && <Aviso tom="pri">Já havia um candidato com esse e-mail no banco de talentos. Reaproveitamos o cadastro e o adicionamos a esta vaga.</Aviso>}
        {etapa?.tipo === "ativo" && sit?.atrasado && (
          <Aviso>{cand.nome.split(" ")[0]} está há {sit.dias} dias em {etapa.nome}, acima do prazo de retorno de {etapa.prazo_retorno_dias} dias. Dê um retorno ou mova de etapa.</Aviso>
        )}

        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_330px]">
          <div className="grid min-w-0 content-start gap-4">
            {equipe && (
              <Cartao className="grid gap-4 p-5 sm:grid-cols-2">
                <div>
                  <h2 className="mb-2 text-[15px] font-bold">Etapa</h2>
                  <MoverEtapa id={c.id} atual={c.etapa_id} etapas={etapas ?? []} nome={cand.nome} />
                </div>
                <div>
                  <h2 className="mb-2 text-[15px] font-bold">Participação</h2>
                  <AcoesCandidatura id={c.id} status={c.status} nome={cand.nome} />
                  {c.motivo_saida && <p className="mt-2 text-[12.5px] text-suave">Motivo registrado: {c.motivo_saida}</p>}
                </div>
              </Cartao>
            )}

            {(equipe || pendencias.length > 0) && (
              <Cartao>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-linha px-5 py-4">
                  <h2 className="text-[16px] font-bold">Pendências {pendencias.length > 0 && <span className="text-suave">({pendencias.length})</span>}</h2>
                </div>
                {pendencias.length > 0 && (
                  <ul className="divide-y divide-linha border-b border-linha">
                    {pendencias.map((x) => <ItemPendencia key={x.id} p={{ ...x, contexto: null }} podeResolver={equipe || x.aguardando === "gestor"} podeCancelar={equipe} />)}
                  </ul>
                )}
                {equipe && <div className="p-5"><NovaPendencia candidaturaId={c.id} pessoas={pessoas} consultoria={Boolean(empresa?.modo_consultoria)} /></div>}
              </Cartao>
            )}

            {equipe && (
              <Cartao>
                <div id="conversa" className="scroll-mt-24 border-b border-linha px-5 py-4">
                  <h2 className="text-[16px] font-bold">Conversa com {cand.nome.split(" ")[0]} {naoLidas > 0 && <span className="ml-1 rounded-full bg-pri px-2 py-0.5 text-[12px] text-white">{naoLidas} nova{naoLidas === 1 ? "" : "s"}</span>}</h2>
                  <p className="mt-0.5 text-[12.5px] text-suave">Mensagens privadas entre a equipe e o candidato, pela página pessoal dele.</p>
                </div>
                <div className="p-5">
                  <Conversa candidaturaId={c.id} itens={conversa} nome={cand.nome} temTelefone={Boolean(cand.telefone)} naoLidas={naoLidas} />
                </div>
              </Cartao>
            )}

            {equipe && (
              <Cartao>
                <div className="border-b border-linha px-5 py-4">
                  <h2 className="text-[16px] font-bold">Mensagens por WhatsApp e e-mail</h2>
                  <p className="mt-0.5 text-[12.5px] text-suave">Prepare com um modelo, envie pelo seu WhatsApp ou e-mail e confirme aqui. Nada sai sem você.</p>
                </div>
                <div className="grid gap-4 p-5">
                  <NovaMensagem candidaturaId={c.id} modelos={modelos ?? []} valores={valores} telefone={cand.telefone} temPrazo={Boolean(aberto)} />
                  <ListaMensagens candidaturaId={c.id} mensagens={mensagens as never} telefone={cand.telefone} email={cand.email} temPrazo={Boolean(aberto)} />
                </div>
              </Cartao>
            )}

            <Cartao>
              <div className="border-b border-linha px-5 py-4">
                <h2 className="text-[16px] font-bold">Feedbacks</h2>
                {vaga.criterios.length > 0 && <p className="mt-0.5 text-[12.5px] text-suave">Critérios da vaga: {vaga.criterios.join(" · ")}</p>}
              </div>
              <div className="grid gap-4 p-5">
                {(feedbacks ?? []).length === 0 && <p className="text-[13px] text-suave">Nenhum feedback ainda.</p>}
                {(feedbacks ?? []).map((f) => {
                  const r = RECOMENDACAO[f.recomendacao as keyof typeof RECOMENDACAO];
                  return (
                    <article key={f.id} className="rounded-lg border border-linha p-3.5">
                      <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-suave">
                        <Etiqueta tom={r.tom}>{r.nome}</Etiqueta>
                        <span>{f.autor_externo ?? (f.autor_id ? nome.get(f.autor_id) ?? "—" : "—")} · {dataHora(f.criado_em)}</span>
                        {f.visibilidade === "interna" && <Etiqueta>Só equipe</Etiqueta>}
                      </div>
                      {f.texto && <p className="mt-2 whitespace-pre-line text-[14px]">{f.texto}</p>}
                    </article>
                  );
                })}
                <details className="rounded-lg bg-claro p-4" open={(feedbacks ?? []).length === 0 && !equipe}>
                  <summary className="cursor-pointer text-[13.5px] font-semibold text-pri">Registrar feedback</summary>
                  <div className="mt-3"><FormFeedback id={c.id} gestor={!equipe} /></div>
                </details>
              </div>
            </Cartao>

            {equipe && (
              <Cartao>
                <div className="border-b border-linha px-5 py-4">
                  <h2 className="text-[16px] font-bold">Notas internas</h2>
                  <p className="mt-0.5 text-[12.5px] text-suave">Só a equipe de recrutamento vê. Gestores e candidatos nunca veem.</p>
                </div>
                <div className="grid gap-3 p-5">
                  <FormNota id={c.id} />
                  {(notas ?? []).map((n) => (
                    <article key={n.id} className="border-l-2 border-pri/30 pl-3">
                      <p className="whitespace-pre-line text-[14px]">{n.texto}</p>
                      <div className="mt-0.5 text-[12px] text-suave">{n.autor_id ? nome.get(n.autor_id) ?? "—" : "—"} · {dataHora(n.criado_em)}</div>
                    </article>
                  ))}
                </div>
              </Cartao>
            )}
          </div>

          <div className="grid min-w-0 content-start gap-4">
            <Cartao className={`p-5 ${aberto && new Date(aberto.prometido_para) < new Date() ? "border-atraso/40" : ""}`}>
              <h2 className="mb-3 text-[15px] font-bold">Próximo retorno ao candidato</h2>
              <CartaoRetorno candidaturaId={c.id} compromisso={aberto} ultimoCumprido={ultimoCumprido} prazoPadrao={etapa?.prazo_retorno_dias ?? 3} nome={cand.nome} podeEditar={equipe} />
            </Cartao>
            {equipe && (
              <Cartao className="p-5">
                <h2 className="mb-2 text-[15px] font-bold">Link de acompanhamento</h2>
                <CartaoLink ativo={linkAtivo} gerar={criarLinkCandidato.bind(null, c.id)}
                  explicacao={`Uma página sem login onde ${cand.nome.split(" ")[0]} vê a etapa, a data do próximo retorno e as mensagens já enviadas. Nada interno aparece.`} />
              </Cartao>
            )}
            <Cartao className="p-5">
              <h2 className="mb-3 text-[15px] font-bold">Contato</h2>
              <dl className="grid gap-2.5 text-[14px]">
                {cand.email && <div><dt className="sr-only">E-mail</dt><dd><a className="text-pri underline-offset-4 hover:underline" href={`mailto:${cand.email}`}>{cand.email}</a></dd></div>}
                {cand.telefone && <div><dt className="sr-only">Telefone</dt><dd>{cand.telefone}</dd></div>}
                {cand.linkedin && <div><dt className="sr-only">LinkedIn</dt><dd>{urlLinkedin(cand.linkedin) ? <LinkLinkedin url={cand.linkedin} nome={cand.nome} comTexto /> : <span className="text-suave">{cand.linkedin}</span>}</dd></div>}
                {cand.cidade && <div><dt className="sr-only">Cidade</dt><dd>{cand.cidade}</dd></div>}
                <div className="text-[12.5px] text-suave">{ORIGEM[cand.origem] ?? cand.origem} · na vaga {haQuantoTempo(c.criado_em)}</div>
              </dl>
            </Cartao>
            {equipe && (outras ?? []).length > 0 && (
              <Cartao className="p-5">
                <h2 className="mb-2 text-[15px] font-bold">Outras vagas</h2>
                <ul className="grid gap-1.5 text-[13.5px]">
                  {(outras ?? []).map((o) => (
                    <li key={o.id}><Link href={`/candidaturas/${o.id}`} className="hover:text-pri">{(o.vagas as unknown as { titulo: string })?.titulo}</Link> <span className="text-suave">· {STATUS_CANDIDATURA[o.status as StatusCandidatura]?.nome}</span></li>
                  ))}
                </ul>
              </Cartao>
            )}
            <Cartao className="p-5">
              <h2 className="mb-3 text-[15px] font-bold">Histórico</h2>
              <ol className="grid gap-3">
                {((eventos ?? []) as Evento[]).map((e) => (
                  <li key={e.id} className="border-l-2 border-linha pl-3">
                    <div className="text-[13.5px]">{descrever(e)}</div>
                    <div className="text-[12px] text-suave">{dataHora(e.criado_em)}{e.ator_id && ` · ${nome.get(e.ator_id) ?? "alguém"}`}</div>
                  </li>
                ))}
              </ol>
            </Cartao>
          </div>
        </div>
      </div>
    </>
  );
}
