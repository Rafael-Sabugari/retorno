import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { usuarioAtual } from "@/lib/sessao";
import { supabaseServidor } from "@/lib/supabase/server";
import { Aviso, Cartao, Etiqueta } from "@/components/ui";
import { Marca } from "@/components/app/Marca";
import { aceitarConvite } from "@/actions/workspace";
import { BotaoEnviar } from "@/components/app/BotaoEnviar";
import { FormWorkspace } from "./FormWorkspace";

export const metadata: Metadata = { title: "Primeiro acesso" };

const ERROS: Record<string, string> = {
  convite_expirado: "Este convite expirou. Peça um novo para quem convidou você.",
  convite_outro_email: "Este convite foi enviado para outro e-mail. Entre com o e-mail convidado.",
  convite_ja_usado: "Este convite já foi usado.",
  convite_invalido: "Convite inválido ou cancelado.",
};

export default async function PrimeiroAcesso({ searchParams }: PageProps<"/primeiro-acesso">) {
  const user = await usuarioAtual();
  if (!user) redirect("/entrar");
  const supabase = await supabaseServidor();
  const [{ count }, { data: convites }] = await Promise.all([
    supabase.from("membros").select("*", { count: "exact", head: true }).eq("usuario_id", user.id),
    supabase.rpc("meus_convites"),
  ]);
  const p = await searchParams;
  const erro = typeof p.erro === "string" ? ERROS[p.erro] ?? ERROS.convite_invalido : undefined;
  if ((count ?? 0) > 0 && !erro) redirect("/inicio");
  const lista = (convites ?? []) as { token: string; empresa_nome: string; papel: string }[];

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="bg-lateral px-5 py-4 sm:px-8"><Marca /></header>
      <main className="mx-auto grid w-full max-w-[460px] gap-5 px-4 py-10">
        {erro && <Aviso>{erro}</Aviso>}
        {lista.length > 0 && (
          <Cartao className="p-6">
            <h2 className="text-[18px] font-bold">Você foi convidada(o)</h2>
            <p className="mb-4 mt-1 text-suave">Entre no workspace de quem convidou você.</p>
            <div className="grid gap-3">
              {lista.map((c) => (
                <form key={c.token} action={aceitarConvite} className="flex items-center justify-between gap-3 rounded-lg border border-linha p-3">
                  <input type="hidden" name="token" value={c.token} />
                  <div>
                    <div className="font-semibold">{c.empresa_nome}</div>
                    <div className="text-[12.5px] text-suave">Papel: {c.papel === "recrutador" ? "Recrutadora" : c.papel === "gestor" ? "Gestor" : "Admin"}</div>
                  </div>
                  <BotaoEnviar pendente="Entrando…">Aceitar</BotaoEnviar>
                </form>
              ))}
            </div>
          </Cartao>
        )}
        <Cartao className="p-6 sm:p-8">
          <Etiqueta tom="pri">Primeiro acesso</Etiqueta>
          <h1 className="mt-3 text-[24px] font-bold tracking-[-0.02em]">Crie o workspace da sua empresa</h1>
          <p className="mb-6 mt-1.5 text-suave">Configure seu espaço no Retorno para começar a abrir vagas e convidar seu time.</p>
          <FormWorkspace empresa={(user.user_metadata?.empresa as string) ?? ""} nome={(user.user_metadata?.nome as string) ?? ""} />
        </Cartao>
      </main>
    </div>
  );
}
