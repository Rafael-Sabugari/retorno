"use client";
import { useActionState, useState } from "react";
import { registrarParecerCliente } from "@/actions/publico";
import type { Estado } from "@/actions/auth";
import { Aviso, Botao, Campo, Entrada, Texto } from "@/components/ui";
import { BotaoEnviar } from "@/components/app/BotaoEnviar";

export function Parecer({ token, candidatura, nome }: { token: string; candidatura: string; nome: string }) {
  const [estado, acao] = useActionState<Estado, FormData>(registrarParecerCliente, {});
  const [aberto, setAberto] = useState(false);
  if (estado.ok) return <p role="status" className="text-[13px] font-medium text-ok">{estado.ok}</p>;
  if (!aberto) return <Botao className="min-h-9 w-fit" onClick={() => setAberto(true)}>Dar parecer sobre {nome.split(" ")[0]}</Botao>;
  return (
    <form action={acao} className="grid gap-3 rounded-lg bg-claro p-3.5">
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="candidatura" value={candidatura} />
      <fieldset className="flex flex-wrap gap-2">
        <legend className="mb-1.5 text-[13px] font-semibold">Sua avaliação</legend>
        {[["avancar", "Seguir com a pessoa"], ["seguir_avaliando", "Preciso de mais informações"], ["nao_avancar", "Não seguir"]].map(([v, r]) => (
          <label key={v} className="flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border border-linha bg-cartao px-3 text-[13.5px] has-[:checked]:border-pri has-[:checked]:bg-pri-claro has-[:checked]:font-semibold">
            <input type="radio" name="recomendacao" value={v} required className="accent-[var(--color-pri)]" />{r}
          </label>
        ))}
      </fieldset>
      <Campo rotulo="Comentário"><Texto name="texto" rows={3} maxLength={3000} /></Campo>
      <Campo rotulo="Seu nome" obrigatorio><Entrada name="nome" required maxLength={100} autoComplete="name" /></Campo>
      <div className="flex gap-2">
        <BotaoEnviar pendente="Enviando…">Enviar parecer</BotaoEnviar>
        <Botao type="button" variante="fantasma" onClick={() => setAberto(false)}>Cancelar</Botao>
      </div>
      {estado.erro && <Aviso>{estado.erro}</Aviso>}
    </form>
  );
}
