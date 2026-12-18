import type { Metadata } from "next";
import Link from "next/link";
import { sessao } from "@/lib/sessao";
import { carregarPendencias } from "@/lib/pendencias";
import { Aviso, Cartao, CabecalhoPagina, Etiqueta } from "@/components/ui";
import { AGUARDANDO, dataExtenso, diasDesde, prazoRelativo, situacaoEtapa } from "@/lib/formato";

export const metadata: Metadata = { title: "Início" };

type Retorno = {
  candidatura_id: string; vaga_id: string; vaga_titulo: string; candidato_nome: string; etapa_nome: string | null; etapa_desde: string;
  prazo_retorno_dias: number | null; responsavel_id: string | null; prometido_para: string | null; comunicado_em: string | null; status: string;
};

export default async function Inicio({ searchParams }: PageProps<"/inicio">) {
  const s = await sessao();
  const p = await searchParams;
  const eid = s.atual.empresa_id;
  const equipe = s.atual.papel !== "gestor";
  const admin = s.atual.papel === "admin";

  const [{ count: membros }, { count: convites }, { count: vagasTotal }, { data: ret }, pendencias] = await Promise.all([
    s.supabase.from("membros").select("*", { count: "exact", head: true }).eq("empresa_id", eid),
    s.supabase.from("convites").select("*", { count: "exact", head: true }).eq("empresa_id", eid).is("cancelado_em", null),
    s.supabase.from("vagas").select("*", { count: "exact", head: true }).eq("empresa_id", eid),
    s.supabase.from("retornos").select("candidatura_id, vaga_id, vaga_titulo, candidato_nome, etapa_nome, etapa_desde, prazo_retorno_dias, responsavel_id, prometido_para, comunicado_em, status").eq("empresa_id", eid).limit(1000),
    carregarPendencias(),
  ]);
  const { data: novas } = equipe
    ? await s.supabase.from("mensagens").select("candidatura_id, criado_em, candidaturas(candidatos(nome), vagas(titulo))").eq("empresa_id", eid).eq("direcao", "entrada").is("lida_em", null).order("criado_em", { ascending: false }).limit(50)
    : { data: [] };
  const conversasNovas = [...new Map((novas ?? []).map((m) => [m.candidatura_id, m])).values()];
  const retornos = (ret ?? []) as Retorno[];

  const vencidos = retornos.filter((r) => r.prometido_para && prazoRelativo(r.prometido_para).dias < 0);
  const proximos = retornos.filter((r) => r.prometido_para && [0, 1].includes(prazoRelativo(r.prometido_para).dias));
  const semPrazo = retornos.filter((r) => !r.prometido_para && r.status === "ativa");
  const minhasPend = equipe
    ? pendencias.filter((x) => x.aguardando === "recrutadora" && (x.responsavel_id === s.user.id || (!x.responsavel_id && (x.vaga_resp === s.user.id || !x.vaga_resp))))
    : pendencias.filter((x) => x.aguardando === "gestor");

  // Gargalos: candidatos acima do prazo da etapa, agrupados por vaga + etapa.
  const grupos = new Map<string, { vaga_id: string; vaga: string; etapa: string; qtd: number; pior: number }>();
  for (const r of retornos) {
    if (r.status !== "ativa" || !r.prazo_retorno_dias) continue;
    const sit = situacaoEtapa(r.etapa_desde, r.prazo_retorno_dias);
    if (!sit.atrasado) continue;
    const k = `${r.vaga_id}|${r.etapa_nome}`;
    const g = grupos.get(k) ?? { vaga_id: r.vaga_id, vaga: r.vaga_titulo, etapa: r.etapa_nome ?? "—", qtd: 0, pior: 0 };
    g.qtd++; g.pior = Math.max(g.pior, sit.dias - r.prazo_retorno_dias);
    grupos.set(k, g);
  }
  const gargalos = [...grupos.values()].sort((a, b) => b.qtd - a.qtd || b.pior - a.pior).slice(0, 6);
  const esperando = (["gestor", "cliente", "candidato"] as const).map((a) => {
    const itens = pendencias.filter((x) => x.aguardando === a);
    return { a, qtd: itens.length, mais_antiga: itens.reduce((m, x) => Math.max(m, diasDesde(x.criado_em)), 0) };
  }).filter((x) => x.qtd > 0);

  const passos = [
    { feito: true, titulo: "Criar o workspace", href: undefined as string | undefined },
    ...(admin ? [{ feito: (membros ?? 0) > 1 || (convites ?? 0) > 0, titulo: "Convidar sua equipe", href: "/configuracoes/usuarios" }] : []),
    ...(admin ? [{ feito: (vagasTotal ?? 0) > 0, titulo: "Revisar etapas e prazos de retorno", href: "/configuracoes/etapas" }] : []),
    ...(equipe ? [{ feito: (vagasTotal ?? 0) > 0, titulo: "Criar a primeira vaga", href: "/vagas/nova" }] : []),
  ];
  const faltaPasso = passos.some((x) => !x.feito);
  const data = new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", timeZone: "America/Sao_Paulo" });

  const agora = [
    ...conversasNovas.map((m) => {
      const ct = m.candidaturas as unknown as { candidatos: { nome: string } | null; vagas: { titulo: string } | null } | null;
      return { chave: `m${m.candidatura_id}`, href: `/candidaturas/${m.candidatura_id}#conversa`, titulo: `${ct?.candidatos?.nome ?? "Candidato"} respondeu`, sub: ct?.vagas?.titulo ?? "", tom: "pri" as const, rotulo: "mensagem nova" };
    }),
    ...vencidos.map((r) => ({ chave: `r${r.candidatura_id}`, href: `/candidaturas/${r.candidatura_id}`, titulo: `Retorno vencido: ${r.candidato_nome}`, sub: `${r.vaga_titulo} · prometido para ${dataExtenso(r.prometido_para!)}`, tom: "atraso" as const, rotulo: prazoRelativo(r.prometido_para!).texto })),
    ...minhasPend.filter((x) => x.prazo && prazoRelativo(x.prazo).dias <= 1).map((x) => ({ chave: `p${x.id}`, href: x.contexto?.href ?? "/pendencias", titulo: x.motivo, sub: x.contexto?.rotulo ?? "", tom: "atencao" as const, rotulo: `prazo ${prazoRelativo(x.prazo!).texto}` })),
    ...proximos.map((r) => ({ chave: `h${r.candidatura_id}`, href: `/candidaturas/${r.candidatura_id}`, titulo: `Retorno para ${r.candidato_nome}`, sub: r.vaga_titulo, tom: "atencao" as const, rotulo: prazoRelativo(r.prometido_para!).texto })),
  ].slice(0, 8);

  const kpi = (n: number, rotulo: string, href: string, tom?: "atraso" | "atencao") => (
    <Link href={href} className="rounded-cartao border border-linha bg-cartao p-4 transition-colors hover:border-pri/40">
      <div className={`text-[28px] font-bold leading-tight ${n && tom === "atraso" ? "text-atraso" : n && tom === "atencao" ? "text-atencao" : ""}`}>{n}</div>
      <div className="text-[12.5px] font-semibold text-suave">{rotulo}</div>
    </Link>
  );

  return (
    <>
      <CabecalhoPagina titulo={`Olá, ${s.nome.split(" ")[0]}`} descricao={data.charAt(0).toUpperCase() + data.slice(1)} />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
        {p.bem_vindo && <Aviso tom="ok">Workspace criado. Bem-vinda(o) ao Retorno!</Aviso>}
        {p.convite && <Aviso tom="ok">Convite aceito. Você agora faz parte de {s.atual.empresa_nome}.</Aviso>}
        {p.senha && <Aviso tom="ok">Senha alterada com sucesso.</Aviso>}
        {p.sem_permissao && <Aviso>Seu papel nesta empresa não tem acesso àquela página.</Aviso>}

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {kpi(vencidos.length, "Retornos vencidos", "/retornos#vencidos", "atraso")}
          {kpi(proximos.length, "Retornos para hoje/amanhã", "/retornos#hoje", "atencao")}
          {kpi(semPrazo.length, "Candidatos sem prazo combinado", "/retornos#sem")}
          {kpi(minhasPend.length, equipe ? "Pendências com você" : "Pendências aguardando você", "/pendencias", "atencao")}
        </div>

        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
          <Cartao>
            <div className="border-b border-linha px-5 py-4">
              <h2 className="text-[16px] font-bold">Precisa de atenção agora</h2>
              <p className="text-[12.5px] text-suave">Respostas de candidatos, retornos prometidos que venceram ou vencem logo, e pendências suas com prazo curto.</p>
            </div>
            {agora.length === 0 ? (
              <p className="px-5 py-6 text-[13.5px] text-suave">{retornos.length ? "Tudo em dia. Nenhum retorno vencendo agora." : "Quando houver candidatos com prazo combinado, o que estiver vencendo aparece aqui."}</p>
            ) : (
              <ul className="divide-y divide-linha">
                {agora.map((x) => (
                  <li key={x.chave} className="relative flex flex-wrap items-center gap-3 px-5 py-3.5 hover:bg-claro/60">
                    <div className="min-w-0 flex-1">
                      <Link href={x.href} className="font-semibold after:absolute after:inset-0 hover:text-pri">{x.titulo}</Link>
                      <div className="truncate text-[12.5px] text-suave">{x.sub}</div>
                    </div>
                    <Etiqueta tom={x.tom}>{x.rotulo}</Etiqueta>
                  </li>
                ))}
              </ul>
            )}
          </Cartao>

          <div className="grid content-start gap-4">
            <Cartao>
              <div className="border-b border-linha px-5 py-4">
                <h2 className="text-[16px] font-bold">Onde está travando</h2>
                <p className="text-[12.5px] text-suave">Candidatos há mais tempo que o prazo da etapa.</p>
              </div>
              {gargalos.length === 0 ? <p className="px-5 py-5 text-[13.5px] text-suave">Nenhuma etapa acima do prazo.</p> : (
                <ul className="divide-y divide-linha">
                  {gargalos.map((g) => (
                    <li key={g.vaga_id + g.etapa} className="relative px-5 py-3 hover:bg-claro/60">
                      <Link href={`/vagas/${g.vaga_id}`} className="font-semibold after:absolute after:inset-0 hover:text-pri">{g.vaga}</Link>
                      <div className="text-[12.5px]"><span className="font-semibold text-atraso">{g.qtd} em {g.etapa}</span> <span className="text-suave">· até {g.pior} dia{g.pior === 1 ? "" : "s"} além do prazo</span></div>
                    </li>
                  ))}
                </ul>
              )}
            </Cartao>
            {esperando.length > 0 && (
              <Cartao className="p-5">
                <h2 className="mb-2 text-[15px] font-bold">Esperando outras pessoas</h2>
                <ul className="grid gap-2 text-[13.5px]">
                  {esperando.map((x) => (
                    <li key={x.a} className="flex items-center justify-between gap-2">
                      <Link href="/pendencias?ver=todas" className="hover:text-pri">{AGUARDANDO[x.a].nome}</Link>
                      <span className="text-suave">{x.qtd} · a mais antiga há {x.mais_antiga} dia{x.mais_antiga === 1 ? "" : "s"}</span>
                    </li>
                  ))}
                </ul>
              </Cartao>
            )}
            {faltaPasso && (
              <Cartao className="p-5">
                <h2 className="mb-2 text-[15px] font-bold">Primeiros passos</h2>
                <ol className="grid gap-2 text-[13.5px]">
                  {passos.map((x) => (
                    <li key={x.titulo} className="flex items-center gap-2">
                      <span className={`grid h-6 w-6 place-items-center rounded-full text-[11px] font-bold ${x.feito ? "bg-ok-claro text-ok" : "bg-pri-claro text-pri"}`}>{x.feito ? "✓" : "•"}</span>
                      {x.href && !x.feito ? <Link href={x.href} className="font-semibold text-pri hover:underline">{x.titulo}</Link> : <span className={x.feito ? "text-suave line-through" : ""}>{x.titulo}</span>}
                    </li>
                  ))}
                </ol>
              </Cartao>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
