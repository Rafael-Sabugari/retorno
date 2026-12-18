"use client";
import { useActionState, useState } from "react";
import { anonimizarCandidato } from "@/actions/candidatos";
import type { Estado } from "@/actions/auth";
import { Aviso, Botao, Campo, Entrada } from "@/components/ui";
import { BotaoEnviar } from "@/components/app/BotaoEnviar";

export function Anonimizar({ id, nome }: { id: string; nome: string }) {
  const [estado, acao] = useActionState<Estado, FormData>(anonimizarCandidato, {});
  const [aberto, setAberto] = useState(false);
  if (!aberto) return <Botao variante="perigo" className="min-h-9" onClick={() => setAberto(true)}>Anonimizar dados…</Botao>;
  return (
    <form action={acao} role="alertdialog" aria-labelledby="anon-t" className="grid gap-3 rounded-lg border border-atraso/30 bg-atraso-claro/40 p-3.5">
      <input type="hidden" name="id" value={id} />
      <div id="anon-t" className="text-[13.5px] font-semibold text-atraso">Isso não pode ser desfeito.</div>
      <p className="text-[12.5px]">Nome, contatos, textos de mensagens e notas de {nome} serão apagados. Ficam só números agregados (etapas e datas). Exporte os dados antes se a pessoa pediu uma cópia.</p>
      <Campo rotulo="Motivo (opcional)"><Entrada name="motivo" maxLength={500} placeholder="Ex.: pedido do titular por e-mail" /></Campo>
      <Campo rotulo="Digite ANONIMIZAR para confirmar"><Entrada name="confirmacao" required autoComplete="off" /></Campo>
      <div className="flex gap-2">
        <BotaoEnviar variante="perigo" pendente="Anonimizando…">Anonimizar definitivamente</BotaoEnviar>
        <Botao type="button" variante="fantasma" onClick={() => setAberto(false)}>Cancelar</Botao>
      </div>
      {estado.erro && <Aviso>{estado.erro}</Aviso>}
    </form>
  );
}
