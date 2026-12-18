"use client";
import { useFormStatus } from "react-dom";
import { Botao } from "@/components/ui";
import type { ReactNode } from "react";

export function BotaoEnviar({ children, pendente, variante = "primario", className }: { children: ReactNode; pendente?: string; variante?: "primario" | "secundario" | "perigo"; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <Botao type="submit" variante={variante} disabled={pending} aria-busy={pending} className={className}>
      {pending ? pendente ?? "Aguarde…" : children}
    </Botao>
  );
}
