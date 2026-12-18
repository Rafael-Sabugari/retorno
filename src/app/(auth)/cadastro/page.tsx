import type { Metadata } from "next";
import { Cartao, Etiqueta } from "@/components/ui";
import { FormCadastro } from "./Form";

export const metadata: Metadata = { title: "Criar conta" };

export default function Cadastro() {
  return (
    <Cartao className="p-6 sm:p-8">
      <Etiqueta tom="pri">Primeiro acesso</Etiqueta>
      <h1 className="mt-3 text-[24px] font-bold tracking-[-0.02em]">Crie o workspace da sua empresa</h1>
      <p className="mb-6 mt-1.5 text-suave">Configure seu espaço no Retorno para começar a abrir vagas e convidar seu time.</p>
      <FormCadastro />
    </Cartao>
  );
}
