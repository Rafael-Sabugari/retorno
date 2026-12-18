"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { salvarCliente } from "@/actions/clientes";
import type { Estado } from "@/actions/auth";
import { Aviso, Botao, Campo, Entrada } from "@/components/ui";
import { BotaoEnviar } from "@/components/app/BotaoEnviar";

type Cliente = { id?: string; nome: string; contato_nome: string | null; contato_email: string | null };

export function FormCliente({ inicial, aberto: abertoInicial = false, rotuloBotao = "+ Novo cliente" }: { inicial?: Cliente; aberto?: boolean; rotuloBotao?: string }) {
  const [estado, acao] = useActionState<Estado, FormData>(salvarCliente, {});
  const [aberto, setAberto] = useState(abertoInicial);
  const form = useRef<HTMLFormElement>(null);
  const novo = !inicial?.id;

  // Depois de cadastrar um cliente novo, limpa o formulário para o próximo.
  useEffect(() => { if (estado.ok && novo) form.current?.reset(); }, [estado, novo]);

  if (!aberto)
    return (
      <div className="flex flex-wrap items-center gap-3">
        <Botao variante={novo ? "primario" : "secundario"} onClick={() => setAberto(true)}>{rotuloBotao}</Botao>
        {estado.ok && <span role="status" className="text-[13.5px] font-medium text-ok">{estado.ok}</span>}
      </div>
    );

  return (
    <form ref={form} action={acao} className="grid gap-4 rounded-cartao border border-linha bg-cartao p-5 sm:grid-cols-3">
      <input type="hidden" name="id" value={inicial?.id ?? ""} />
      <Campo rotulo="Nome do cliente" obrigatorio>
        <Entrada name="nome" defaultValue={inicial?.nome} required maxLength={160} autoFocus />
      </Campo>
      <Campo rotulo="Contato no cliente">
        <Entrada name="contato_nome" defaultValue={inicial?.contato_nome ?? ""} maxLength={120} placeholder="Quem aprova as contratações" />
      </Campo>
      <Campo rotulo="E-mail do contato">
        <Entrada name="contato_email" type="email" defaultValue={inicial?.contato_email ?? ""} />
      </Campo>
      <div className="flex flex-wrap items-center gap-2 sm:col-span-3">
        <BotaoEnviar pendente="Salvando…">{novo ? "Cadastrar cliente" : "Salvar"}</BotaoEnviar>
        <Botao type="button" variante="fantasma" onClick={() => setAberto(false)}>{estado.ok ? "Fechar" : "Cancelar"}</Botao>
        {estado.ok && <span role="status" className="text-[13.5px] font-medium text-ok">{estado.ok}</span>}
      </div>
      {estado.erro && <div className="sm:col-span-3"><Aviso>{estado.erro}</Aviso></div>}
    </form>
  );
}
