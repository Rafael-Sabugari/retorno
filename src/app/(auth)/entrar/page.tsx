import type { Metadata } from "next";
import { Cartao } from "@/components/ui";
import { FormEntrar } from "../FormEntrar";

export const metadata: Metadata = { title: "Entrar" };

const AVISOS: Record<string, string> = {
  confirmado: "E-mail confirmado. Agora é só entrar.",
  saiu: "Você saiu da sua conta.",
};

export default async function Entrar({ searchParams }: PageProps<"/entrar">) {
  const p = await searchParams;
  const voltar = typeof p.voltar === "string" ? p.voltar : undefined;
  const aviso = typeof p.aviso === "string" ? AVISOS[p.aviso] : undefined;
  return (
    <Cartao className="p-6 sm:p-8">
      <h1 className="text-[24px] font-bold tracking-[-0.02em]">Acesse sua conta no Retorno</h1>
      <p className="mb-6 mt-1.5 text-suave">Gerencie vagas, candidatos e processos seletivos da sua empresa.</p>
      <FormEntrar voltar={voltar} aviso={aviso} />
    </Cartao>
  );
}
