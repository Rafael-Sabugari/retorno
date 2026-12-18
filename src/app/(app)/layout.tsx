import { sessao } from "@/lib/sessao";
import { Lateral } from "@/components/app/Lateral";
import { Topo } from "@/components/app/Topo";
import { ProvedorDesfazer } from "@/components/app/Desfazer";

export default async function LayoutApp({ children }: LayoutProps<"/">) {
  const s = await sessao();
  const { data: empresa } = await s.supabase.from("empresas").select("plano, modo_consultoria").eq("id", s.atual.empresa_id).maybeSingle();
  return (
    <div className="lg:grid lg:grid-cols-[240px_minmax(0,1fr)]">
      <Lateral plano={empresa?.plano ?? "gratuito"} papel={s.atual.papel} consultoria={empresa?.modo_consultoria ?? true} />
      <div className="min-w-0">
        <Topo nome={s.nome} email={s.email} atual={s.atual} vinculos={s.vinculos} />
        <main className="mx-auto w-full max-w-[1280px] px-4 py-6 pb-24 sm:px-8 sm:py-8 sm:pb-24"><ProvedorDesfazer>{children}</ProvedorDesfazer></main>
      </div>
    </div>
  );
}
