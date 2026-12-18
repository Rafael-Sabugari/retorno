import type { Metadata } from "next";
import Link from "next/link";
import { sessao } from "@/lib/sessao";
import { Aviso, Cartao, CabecalhoPagina, Etiqueta } from "@/components/ui";

export const metadata: Metadata = { title: "Início" };

export default async function Inicio({ searchParams }: PageProps<"/inicio">) {
  const s = await sessao();
  const p = await searchParams;
  const eid = s.atual.empresa_id;
  const [{ count: membros }, { count: convites }, { count: vagas }] = await Promise.all([
    s.supabase.from("membros").select("*", { count: "exact", head: true }).eq("empresa_id", eid),
    s.supabase.from("convites").select("*", { count: "exact", head: true }).eq("empresa_id", eid).is("cancelado_em", null),
    s.supabase.from("vagas").select("*", { count: "exact", head: true }).eq("empresa_id", eid),
  ]);
  const admin = s.atual.papel === "admin";
  const passos = [
    { feito: true, titulo: "Criar o workspace", texto: `${s.atual.empresa_nome} está pronto.` },
    { feito: (membros ?? 0) > 1 || (convites ?? 0) > 0, titulo: "Convidar sua equipe", texto: "Recrutadoras operam tudo; gestores veem só as vagas deles.", href: "/configuracoes/usuarios", so_admin: true },
    { feito: false, titulo: "Revisar as etapas e os prazos de retorno", texto: "Defina em quantos dias cada candidato terá notícias em cada etapa.", href: "/configuracoes/etapas", so_admin: true },
    { feito: (vagas ?? 0) > 0, titulo: "Criar a primeira vaga", texto: "Com cliente, critérios de avaliação, responsável e gestor.", href: "/vagas/nova", so_equipe: true },
  ].filter((x) => (!x.so_admin || admin) && (!("so_equipe" in x) || s.atual.papel !== "gestor"));
  const data = new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "America/Sao_Paulo" });

  return (
    <>
      <CabecalhoPagina titulo={`Olá, ${s.nome.split(" ")[0]}`} descricao={data.charAt(0).toUpperCase() + data.slice(1)} />
      <div className="grid gap-4">
        {p.bem_vindo && <Aviso tom="ok">Workspace criado. Bem-vinda(o) ao Retorno!</Aviso>}
        {p.convite && <Aviso tom="ok">Convite aceito. Você agora faz parte de {s.atual.empresa_nome}.</Aviso>}
        {p.senha && <Aviso tom="ok">Senha alterada com sucesso.</Aviso>}
        {p.sem_permissao && <Aviso>Seu papel nesta empresa não tem acesso àquela página.</Aviso>}
        <Cartao>
          <div className="border-b border-linha px-6 py-5">
            <h2 className="text-[17px] font-bold">Primeiros passos</h2>
            <p className="mt-1 text-suave">Deixe o workspace pronto antes de cadastrar vagas.</p>
          </div>
          <ol className="divide-y divide-linha">
            {passos.map((x, i) => (
              <li key={x.titulo} className="flex items-center gap-4 px-6 py-4">
                <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-[13px] font-bold ${x.feito ? "bg-ok-claro text-ok" : "bg-pri-claro text-pri"}`}>{x.feito ? "✓" : i + 1}</span>
                <div className="flex-1">
                  <div className="font-semibold">{x.titulo}</div>
                  <div className="text-[13px] text-suave">{x.texto}</div>
                </div>
                {x.href && !x.feito && <Link href={x.href} className="rounded-lg border border-linha px-3 py-2 text-[13px] font-semibold hover:bg-claro">Abrir</Link>}
                {x.feito && <Etiqueta tom="ok">Feito</Etiqueta>}
              </li>
            ))}
          </ol>
        </Cartao>
        <Cartao className="px-6 py-5">
          <h2 className="text-[15px] font-bold">O que vem a seguir</h2>
          <p className="mt-1 text-[13.5px] text-suave">Candidatos, prazos de retorno combinados com cada candidato e a fila de pendências estão sendo construídos e vão aparecer no menu assim que estiverem funcionando.</p>
        </Cartao>
      </div>
    </>
  );
}
