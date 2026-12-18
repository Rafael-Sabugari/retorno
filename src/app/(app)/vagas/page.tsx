import type { Metadata } from "next";
import Link from "next/link";
import { sessao } from "@/lib/sessao";
import { clientesAtivos, empresaAtual, pessoasDaEmpresa } from "@/lib/dados";
import { CabecalhoPagina, Cartao, Etiqueta } from "@/components/ui";
import { haQuantoTempo, MODELO_TRABALHO, plural, PRIORIDADE, STATUS_VAGA, type StatusVaga } from "@/lib/formato";

export const metadata: Metadata = { title: "Vagas" };

const FILTROS = {
  andamento: { nome: "Em andamento", status: ["aberta", "pausada", "rascunho"] },
  encerradas: { nome: "Encerradas", status: ["encerrada"] },
  arquivadas: { nome: "Arquivadas", status: ["arquivada"] },
} as const;
type Filtro = keyof typeof FILTROS;

export default async function Vagas({ searchParams }: PageProps<"/vagas">) {
  const s = await sessao();
  const p = await searchParams;
  const filtro: Filtro = (typeof p.ver === "string" && p.ver in FILTROS ? p.ver : "andamento") as Filtro;
  const cliente = typeof p.cliente === "string" ? p.cliente : "";
  const busca = typeof p.q === "string" ? p.q.trim().slice(0, 80) : "";
  const equipe = s.atual.papel !== "gestor";

  let q = s.supabase
    .from("vagas")
    .select("id, titulo, status, prioridade, modelo_trabalho, localizacao, aberta_em, criado_em, responsavel_id, gestor_id, gestor_nome, clientes(nome), candidaturas(count)")
    .eq("empresa_id", s.atual.empresa_id)
    .in("status", [...FILTROS[filtro].status])
    .order("criado_em", { ascending: false })
    .limit(200);
  if (cliente) q = q.eq("cliente_id", cliente);
  if (busca) q = q.ilike("titulo", `%${busca.replace(/[%_]/g, "")}%`);
  const [{ data: vagas }, empresa, clientes, pessoas] = await Promise.all([q, empresaAtual(), equipe ? clientesAtivos() : Promise.resolve([]), pessoasDaEmpresa()]);
  const nome = new Map(pessoas.map((x) => [x.id, x.nome]));
  const lista = (vagas ?? []).map((v) => ({
    ...v,
    cliente: (v.clientes as unknown as { nome: string } | null)?.nome ?? null,
    total: (v.candidaturas as unknown as { count: number }[])?.[0]?.count ?? 0,
  }));
  const temFiltro = Boolean(cliente || busca);

  const href = (mud: Record<string, string>) => {
    const u = new URLSearchParams({ ...(filtro !== "andamento" && { ver: filtro }), ...(cliente && { cliente }), ...(busca && { q: busca }), ...mud });
    for (const [k, v] of [...u.entries()]) if (!v) u.delete(k);
    const t = u.toString();
    return `/vagas${t ? `?${t}` : ""}`;
  };

  return (
    <>
      <CabecalhoPagina
        titulo={equipe ? "Vagas" : "Minhas vagas"}
        descricao={equipe ? "Todas as vagas da empresa, com quem cuida de cada uma." : "As vagas em que você é o gestor."}
        acoes={equipe && <Link href="/vagas/nova" className="inline-flex min-h-10 items-center rounded-lg border border-pri bg-pri px-4 text-[13.5px] font-semibold text-white hover:bg-pri-escuro">+ Nova vaga</Link>}
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div role="tablist" aria-label="Situação" className="flex rounded-lg border border-linha bg-cartao p-1">
          {(Object.keys(FILTROS) as Filtro[]).map((f) => (
            <Link key={f} role="tab" aria-selected={f === filtro} href={href({ ver: f === "andamento" ? "" : f })}
              className={`rounded-md px-3 py-1.5 text-[13px] font-semibold ${f === filtro ? "bg-pri-claro text-pri" : "text-suave hover:text-tinta"}`}>
              {FILTROS[f].nome}
            </Link>
          ))}
        </div>
        <form className="flex flex-1 flex-wrap gap-2" action="/vagas">
          {filtro !== "andamento" && <input type="hidden" name="ver" value={filtro} />}
          <input name="q" defaultValue={busca} placeholder="Buscar pelo título" aria-label="Buscar vagas pelo título"
            className="min-h-10 min-w-0 flex-1 rounded-lg border border-linha bg-cartao px-3 text-[14px] focus:border-pri focus:outline-none sm:max-w-xs" />
          {equipe && empresa.modo_consultoria && clientes.length > 0 && (
            <select name="cliente" defaultValue={cliente} aria-label="Filtrar por cliente" className="min-h-10 rounded-lg border border-linha bg-cartao px-2 text-[14px]">
              <option value="">Todos os clientes</option>
              {clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
          )}
          <button className="min-h-10 rounded-lg border border-linha bg-cartao px-3 text-[13.5px] font-semibold hover:bg-claro">Filtrar</button>
          {temFiltro && <Link href={href({ q: "", cliente: "" })} className="inline-flex min-h-10 items-center px-2 text-[13px] font-semibold text-pri underline underline-offset-4">Limpar</Link>}
        </form>
      </div>

      {lista.length === 0 ? (
        <Cartao className="px-6 py-12 text-center">
          <h2 className="text-[17px] font-bold">
            {temFiltro ? "Nenhuma vaga encontrada com esses filtros" : filtro === "andamento" ? (equipe ? "Nenhuma vaga em andamento" : "Nenhuma vaga sua em andamento") : `Nenhuma vaga ${FILTROS[filtro].nome.toLowerCase()}`}
          </h2>
          <p className="mx-auto mt-1 max-w-md text-[13.5px] text-suave">
            {temFiltro ? "Tente outra busca ou limpe os filtros." : equipe && filtro === "andamento" ? "Crie a primeira vaga para começar a acompanhar candidatos e prazos de retorno." : !equipe ? "Quando uma recrutadora colocar você como gestor de uma vaga, ela aparece aqui." : ""}
          </p>
          {equipe && filtro === "andamento" && !temFiltro && <Link href="/vagas/nova" className="mt-4 inline-flex min-h-10 items-center rounded-lg bg-pri px-4 text-[13.5px] font-semibold text-white">Criar vaga</Link>}
        </Cartao>
      ) : (
        <Cartao>
          <div className="hidden grid-cols-[minmax(0,2fr)_minmax(0,1fr)_110px_120px_110px] gap-4 border-b border-linha px-6 py-3 text-[12px] font-semibold uppercase tracking-wide text-suave md:grid">
            <span>Vaga</span><span>Responsável</span><span>Candidatos</span><span>Status</span><span>Aberta</span>
          </div>
          <ul className="divide-y divide-linha">
            {lista.map((v) => {
              const st = STATUS_VAGA[v.status as StatusVaga];
              const pr = PRIORIDADE[v.prioridade as keyof typeof PRIORIDADE];
              return (
                <li key={v.id} className="relative grid gap-2 px-6 py-4 hover:bg-claro/60 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_110px_120px_110px] md:items-center md:gap-4">
                  <div className="min-w-0">
                    <Link href={`/vagas/${v.id}`} className="font-semibold after:absolute after:inset-0 hover:text-pri">{v.titulo}</Link>
                    <div className="mt-0.5 truncate text-[12.5px] text-suave">
                      {[v.cliente, MODELO_TRABALHO[v.modelo_trabalho as keyof typeof MODELO_TRABALHO], v.localizacao].filter(Boolean).join(" · ")}
                    </div>
                  </div>
                  <div className="truncate text-[13.5px]"><span className="text-suave md:hidden">Responsável: </span>{v.responsavel_id ? nome.get(v.responsavel_id) ?? "—" : <span className="text-suave">Sem responsável</span>}</div>
                  <div className="text-[13.5px]"><span className="md:hidden">{plural(v.total, "candidato", "candidatos")}</span><span className="hidden font-semibold md:inline">{v.total}</span></div>
                  <div className="flex flex-wrap gap-1">
                    <Etiqueta tom={st.tom}>{st.nome}</Etiqueta>
                    {v.prioridade === "alta" && <Etiqueta tom={pr.tom}>Alta</Etiqueta>}
                  </div>
                  <div className="text-[13px] text-suave">{v.status === "rascunho" ? "—" : haQuantoTempo(v.aberta_em)}</div>
                </li>
              );
            })}
          </ul>
        </Cartao>
      )}
    </>
  );
}
