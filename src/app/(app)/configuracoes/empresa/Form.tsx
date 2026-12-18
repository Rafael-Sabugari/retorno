"use client";
import { useActionState } from "react";
import { salvarEmpresa } from "@/actions/config";
import type { Estado } from "@/actions/auth";
import { Campo, Cartao, Entrada, Selecao } from "@/components/ui";
import { BotaoEnviar } from "@/components/app/BotaoEnviar";

export function FormEmpresa({ nome, retencao, consultoria }: { nome: string; retencao: number; consultoria: boolean }) {
  const [estado, acao] = useActionState<Estado, FormData>(salvarEmpresa, {});
  return (
    <form action={acao} className="grid gap-5 lg:grid-cols-2">
      <Cartao className="grid gap-4 p-6">
        <h2 className="text-[17px] font-bold">Empresa</h2>
        <Campo rotulo="Nome da empresa" obrigatorio><Entrada name="nome" defaultValue={nome} required /></Campo>
        <label className="flex items-start gap-3 rounded-lg border border-linha p-3.5">
          <input type="checkbox" name="modo_consultoria" defaultChecked={consultoria} className="mt-0.5 h-5 w-5 accent-[var(--color-pri)]" />
          <span>
            <span className="block font-semibold">Recrutamos para clientes</span>
            <span className="block text-[13px] text-suave">Ative se vocês são uma consultoria: as vagas ficam organizadas por cliente e o menu mostra Clientes.</span>
          </span>
        </label>
      </Cartao>
      <Cartao className="grid gap-4 p-6">
        <div>
          <h2 className="text-[17px] font-bold">Privacidade e retenção</h2>
          <p className="mt-1 text-[13px] text-suave">Por quanto tempo os dados de candidatos ficam guardados depois que a vaga é encerrada (LGPD).</p>
        </div>
        <Campo rotulo="Retenção de dados" ajuda="A exclusão automática ao fim do prazo entra numa próxima entrega.">
          <Selecao name="retencao_meses" defaultValue={String(retencao)}>
            {[6, 12, 24, 36, 60].map((m) => <option key={m} value={m}>{m} meses</option>)}
          </Selecao>
        </Campo>
      </Cartao>
      <div className="flex flex-wrap items-center gap-3 lg:col-span-2">
        <BotaoEnviar pendente="Salvando…">Salvar alterações</BotaoEnviar>
        {estado.ok && <span role="status" className="text-[13.5px] font-medium text-ok">{estado.ok}</span>}
        {estado.erro && <span role="alert" className="text-[13.5px] font-medium text-atraso">{estado.erro}</span>}
      </div>
    </form>
  );
}
