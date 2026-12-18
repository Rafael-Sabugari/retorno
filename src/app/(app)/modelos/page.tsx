import type { Metadata } from "next";
import { exigirPapel } from "@/lib/sessao";
import { CabecalhoPagina } from "@/components/ui";
import { VARIAVEIS } from "@/lib/modelos";
import { EditorModelo } from "./EditorModelo";

export const metadata: Metadata = { title: "Modelos de mensagem" };

export default async function Modelos() {
  const s = await exigirPapel("admin", "recrutador");
  const { data } = await s.supabase.from("modelos_mensagem").select("id, nome, descricao, assunto, corpo").eq("empresa_id", s.atual.empresa_id).order("criado_em");
  return (
    <>
      <CabecalhoPagina titulo="Modelos de mensagem" descricao="Textos prontos para dar retorno rápido e consistente. As variáveis entre chaves são preenchidas com os dados do candidato." />
      <div className="grid gap-4">
        <EditorModelo novo />
        <details className="rounded-lg border border-linha bg-cartao px-4 py-3 text-[13px]">
          <summary className="cursor-pointer font-semibold">Variáveis disponíveis</summary>
          <ul className="mt-2 grid gap-1 sm:grid-cols-2">
            {VARIAVEIS.map((v) => <li key={v.chave}><code className="rounded bg-claro px-1.5 py-0.5">{`{${v.chave}}`}</code> {v.descricao}</li>)}
          </ul>
        </details>
        {(data ?? []).length === 0 && <p className="text-[13.5px] text-suave">Nenhum modelo. Crie o primeiro.</p>}
        {(data ?? []).map((m) => <EditorModelo key={m.id} m={m} />)}
      </div>
    </>
  );
}
