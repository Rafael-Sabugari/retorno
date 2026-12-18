import type { Metadata } from "next";
import { exigirPapel } from "@/lib/sessao";
import { clientesAtivos, empresaAtual, pessoasDaEmpresa } from "@/lib/dados";
import { CabecalhoPagina } from "@/components/ui";
import { FormVaga } from "../FormVaga";

export const metadata: Metadata = { title: "Nova vaga" };

export default async function NovaVaga({ searchParams }: PageProps<"/vagas/nova">) {
  const s = await exigirPapel("admin", "recrutador");
  const { cliente } = await searchParams;
  const [empresa, clientes, pessoas, { data: etapas }] = await Promise.all([
    empresaAtual(),
    clientesAtivos(),
    pessoasDaEmpresa(),
    s.supabase.from("etapas_modelo").select("nome, prazo_retorno_dias").eq("empresa_id", s.atual.empresa_id).order("ordem"),
  ]);
  const clienteInicial = typeof cliente === "string" && clientes.some((c) => c.id === cliente) ? cliente : null;
  return (
    <>
      <CabecalhoPagina titulo="Nova vaga" descricao="Três passos rápidos. Dá para salvar como rascunho e terminar depois." />
      <FormVaga
        voltar="/vagas"
        consultoria={empresa.modo_consultoria}
        clientes={clientes}
        pessoas={pessoas}
        etapas={etapas ?? []}
        inicial={{
          titulo: "", cliente_id: clienteInicial, localizacao: "", modelo_trabalho: "remoto", prioridade: "media", descricao: "", criterios: [],
          salario_min: null, salario_max: null, responsavel_id: s.atual.papel === "gestor" ? null : s.user.id, gestor_id: null, gestor_nome: null,
        }}
      />
    </>
  );
}
