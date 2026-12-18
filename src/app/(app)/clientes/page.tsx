import type { Metadata } from "next";
import Link from "next/link";
import { exigirPapel } from "@/lib/sessao";
import { empresaAtual } from "@/lib/dados";
import { Aviso, CabecalhoPagina, Cartao, Etiqueta } from "@/components/ui";
import { plural } from "@/lib/formato";
import { FormCliente } from "./FormCliente";

export const metadata: Metadata = { title: "Clientes" };

export default async function Clientes({ searchParams }: PageProps<"/clientes">) {
  const s = await exigirPapel("admin", "recrutador");
  const p = await searchParams;
  const inativos = p.ver === "inativos";
  const [{ data }, empresa] = await Promise.all([
    s.supabase.from("clientes").select("id, nome, contato_nome, contato_email, ativo, vagas(status)").eq("empresa_id", s.atual.empresa_id).eq("ativo", !inativos).order("nome"),
    empresaAtual(),
  ]);
  const clientes = (data ?? []).map((c) => {
    const vagas = (c.vagas as unknown as { status: string }[]) ?? [];
    return { ...c, abertas: vagas.filter((v) => v.status === "aberta" || v.status === "pausada").length, total: vagas.length };
  });

  return (
    <>
      <CabecalhoPagina titulo="Clientes" descricao="Empresas para as quais vocês recrutam. Cada vaga pode ficar ligada a um cliente." />
      <div className="grid gap-4">
        {!empresa.modo_consultoria && (
          <Aviso tom="pri">O modo consultoria está desligado, por isso Clientes não aparece no menu. Você pode ligar em Configurações → Empresa.</Aviso>
        )}
        {!inativos && <FormCliente aberto={clientes.length === 0} />}
        <div className="flex gap-3 text-[13px]">
          <Link href="/clientes" aria-current={!inativos ? "page" : undefined} className={!inativos ? "font-semibold text-pri" : "text-suave hover:text-tinta"}>Ativos</Link>
          <Link href="/clientes?ver=inativos" aria-current={inativos ? "page" : undefined} className={inativos ? "font-semibold text-pri" : "text-suave hover:text-tinta"}>Inativos</Link>
        </div>
        {clientes.length === 0 ? (
          <Cartao className="px-6 py-10 text-center">
            <h2 className="text-[16px] font-bold">{inativos ? "Nenhum cliente inativo" : "Nenhum cliente cadastrado"}</h2>
            <p className="mx-auto mt-1 max-w-md text-[13.5px] text-suave">
              {inativos ? "Clientes desativados aparecem aqui e podem ser reativados." : "Cadastre o primeiro cliente para organizar as vagas por empresa contratante."}
            </p>
          </Cartao>
        ) : (
          <Cartao>
            <ul className="divide-y divide-linha">
              {clientes.map((c) => (
                <li key={c.id} className="relative flex flex-wrap items-center gap-3 px-6 py-4 hover:bg-claro/60">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-pri-claro text-[14px] font-bold text-pri">{c.nome.charAt(0).toUpperCase()}</span>
                  <div className="min-w-0 flex-1">
                    <Link href={`/clientes/${c.id}`} className="font-semibold after:absolute after:inset-0 hover:text-pri">{c.nome}</Link>
                    <div className="truncate text-[12.5px] text-suave">{[c.contato_nome, c.contato_email].filter(Boolean).join(" · ") || "Sem contato cadastrado"}</div>
                  </div>
                  <Etiqueta tom={c.abertas ? "pri" : "neutro"}>{plural(c.abertas, "vaga em andamento", "vagas em andamento")}</Etiqueta>
                </li>
              ))}
            </ul>
          </Cartao>
        )}
      </div>
    </>
  );
}
