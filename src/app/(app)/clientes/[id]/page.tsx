import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirPapel } from "@/lib/sessao";
import { alternarCliente } from "@/actions/clientes";
import { Cartao, Etiqueta } from "@/components/ui";
import { BotaoEnviar } from "@/components/app/BotaoEnviar";
import { haQuantoTempo, STATUS_VAGA, type StatusVaga } from "@/lib/formato";
import { FormCliente } from "../FormCliente";

export const metadata: Metadata = { title: "Cliente" };

export default async function Cliente({ params }: PageProps<"/clientes/[id]">) {
  const s = await exigirPapel("admin", "recrutador");
  const { id } = await params;
  const { data: c } = await s.supabase.from("clientes").select("id, nome, contato_nome, contato_email, ativo").eq("id", id).eq("empresa_id", s.atual.empresa_id).maybeSingle();
  if (!c) notFound();
  const { data: vagas } = await s.supabase.from("vagas").select("id, titulo, status, aberta_em, candidaturas(count)").eq("cliente_id", id).neq("status", "arquivada").order("criado_em", { ascending: false });

  return (
    <>
      <nav aria-label="Trilha" className="mb-3 text-[13px] text-suave"><Link href="/clientes" className="hover:text-tinta">Clientes</Link></nav>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-[26px] font-bold tracking-[-0.02em]">{c.nome}</h1>
          <p className="mt-1 text-[14px] text-suave">{[c.contato_nome, c.contato_email].filter(Boolean).join(" · ") || "Sem contato cadastrado"}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!c.ativo && <Etiqueta>Inativo</Etiqueta>}
          {c.ativo && <Link href={`/vagas/nova?cliente=${c.id}`} className="inline-flex min-h-10 items-center rounded-lg border border-pri bg-pri px-4 text-[13.5px] font-semibold text-white hover:bg-pri-escuro">+ Nova vaga para este cliente</Link>}
        </div>
      </div>

      <div className="grid gap-4">
        <FormCliente inicial={c} rotuloBotao="Editar dados do cliente" />

        <Cartao>
          <div className="border-b border-linha px-6 py-4"><h2 className="text-[17px] font-bold">Vagas</h2></div>
          {(vagas ?? []).length === 0 ? (
            <p className="px-6 py-6 text-[13.5px] text-suave">Nenhuma vaga ligada a este cliente ainda.</p>
          ) : (
            <ul className="divide-y divide-linha">
              {(vagas ?? []).map((v) => {
                const st = STATUS_VAGA[v.status as StatusVaga];
                const total = (v.candidaturas as unknown as { count: number }[])?.[0]?.count ?? 0;
                return (
                  <li key={v.id} className="relative flex flex-wrap items-center gap-3 px-6 py-3.5 hover:bg-claro/60">
                    <Link href={`/vagas/${v.id}`} className="min-w-0 flex-1 font-semibold after:absolute after:inset-0 hover:text-pri">{v.titulo}</Link>
                    <span className="text-[13px] text-suave">{total} candidato{total === 1 ? "" : "s"}{v.status !== "rascunho" && ` · aberta ${haQuantoTempo(v.aberta_em)}`}</span>
                    <Etiqueta tom={st.tom}>{st.nome}</Etiqueta>
                  </li>
                );
              })}
            </ul>
          )}
        </Cartao>

        <Cartao className="flex flex-wrap items-center justify-between gap-3 p-5">
          <div>
            <h2 className="text-[15px] font-bold">{c.ativo ? "Desativar cliente" : "Reativar cliente"}</h2>
            <p className="text-[13px] text-suave">{c.ativo ? "Some das listas de escolha de novas vagas. As vagas e o histórico continuam guardados." : "Volta a aparecer nas listas de escolha de novas vagas."}</p>
          </div>
          <form action={alternarCliente}>
            <input type="hidden" name="id" value={c.id} />
            <input type="hidden" name="ativo" value={String(!c.ativo)} />
            <BotaoEnviar variante={c.ativo ? "perigo" : "secundario"} pendente="Aguarde…">{c.ativo ? "Desativar" : "Reativar"}</BotaoEnviar>
          </form>
        </Cartao>
      </div>
    </>
  );
}
