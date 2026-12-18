import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { exigirPapel } from "@/lib/sessao";
import { clientesAtivos, empresaAtual, pessoasDaEmpresa } from "@/lib/dados";
import { CabecalhoPagina } from "@/components/ui";
import { FormVaga, type VagaForm } from "../../FormVaga";

export const metadata: Metadata = { title: "Editar vaga" };

export default async function EditarVaga({ params }: PageProps<"/vagas/[id]/editar">) {
  const s = await exigirPapel("admin", "recrutador");
  const { id } = await params;
  const { data: vaga } = await s.supabase
    .from("vagas")
    .select("id, titulo, cliente_id, localizacao, modelo_trabalho, prioridade, descricao, criterios, salario_min, salario_max, responsavel_id, gestor_id, gestor_nome, clientes(id, nome)")
    .eq("id", id).eq("empresa_id", s.atual.empresa_id).maybeSingle();
  if (!vaga) notFound();
  const [empresa, ativos, pessoas] = await Promise.all([empresaAtual(), clientesAtivos(), pessoasDaEmpresa()]);
  // Mantém na lista o cliente atual mesmo que tenha sido desativado.
  const atual = vaga.clientes as unknown as { id: string; nome: string } | null;
  const clientes = atual && !ativos.some((c) => c.id === atual.id) ? [...ativos, atual] : ativos;
  return (
    <>
      <CabecalhoPagina titulo="Editar vaga" descricao={vaga.titulo} />
      <FormVaga voltar={`/vagas/${id}`} consultoria={empresa.modo_consultoria || Boolean(vaga.cliente_id)} clientes={clientes} pessoas={pessoas} etapas={[]}
        inicial={{ ...(vaga as unknown as VagaForm), salario_min: vaga.salario_min === null ? null : Number(vaga.salario_min), salario_max: vaga.salario_max === null ? null : Number(vaga.salario_max) }} />
    </>
  );
}
