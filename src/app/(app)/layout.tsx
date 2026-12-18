import { sessao } from "@/lib/sessao";
import { Lateral } from "@/components/app/Lateral";
import { Topo } from "@/components/app/Topo";
import { ProvedorDesfazer } from "@/components/app/Desfazer";

export default async function LayoutApp({ children }: LayoutProps<"/">) {
  const s = await sessao();
  const equipe = s.atual.papel !== "gestor";
  const [{ data: empresa }, { count: naoLidas }] = await Promise.all([
    s.supabase.from("empresas").select("plano, modo_consultoria").eq("id", s.atual.empresa_id).maybeSingle(),
    equipe
      ? s.supabase.from("mensagens").select("*", { count: "exact", head: true }).eq("empresa_id", s.atual.empresa_id).eq("direcao", "entrada").is("lida_em", null)
      : Promise.resolve({ count: 0 }),
  ]);
  return (
    <div className="lg:grid lg:grid-cols-[240px_minmax(0,1fr)]">
      <a href="#conteudo" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-cartao focus:px-4 focus:py-2 focus:font-semibold focus:shadow-lg">Pular para o conteúdo</a>
      <Lateral plano={empresa?.plano ?? "gratuito"} papel={s.atual.papel} consultoria={empresa?.modo_consultoria ?? true} naoLidas={naoLidas ?? 0} />
      <div className="min-w-0">
        <Topo nome={s.nome} email={s.email} atual={s.atual} vinculos={s.vinculos} />
        <main id="conteudo" tabIndex={-1} className="mx-auto w-full max-w-[1280px] px-4 py-6 pb-24 sm:px-8 sm:py-8 sm:pb-24"><ProvedorDesfazer>{children}</ProvedorDesfazer></main>
      </div>
    </div>
  );
}
