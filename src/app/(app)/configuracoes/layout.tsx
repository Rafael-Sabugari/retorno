import { CabecalhoPagina } from "@/components/ui";
import { exigirPapel } from "@/lib/sessao";
import { AbasConfig } from "./Abas";

export default async function LayoutConfig({ children }: LayoutProps<"/configuracoes">) {
  await exigirPapel("admin");
  return (
    <>
      <CabecalhoPagina titulo="Configurações" descricao="Ajuste a sua empresa, equipe, processo e políticas de dados." />
      <AbasConfig />
      <div className="mt-6">{children}</div>
    </>
  );
}
