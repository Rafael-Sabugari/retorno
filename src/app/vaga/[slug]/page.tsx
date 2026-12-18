import type { Metadata } from "next";
import { cache } from "react";
import { supabasePublico } from "@/lib/supabase/server";
import { dataCurta, faixaSalarial, MODELO_TRABALHO } from "@/lib/formato";
import { Formulario } from "./Formulario";

type Vaga = {
  titulo: string; descricao: string; requisitos: string[]; localizacao: string; modelo: keyof typeof MODELO_TRABALHO;
  salario_min: number | null; salario_max: number | null; empresa: string; cliente: string | null; aberta_em: string;
};

const carregar = cache(async (slug: string) => {
  if (!/^[a-z0-9-]{6,80}$/.test(slug)) return null;
  const { data } = await supabasePublico().rpc("vaga_publica", { p_slug: slug });
  return (data ?? null) as Vaga | null;
});

export async function generateMetadata({ params }: PageProps<"/vaga/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const v = await carregar(slug);
  if (!v) return { title: "Vaga indisponível", robots: { index: false } };
  const quem = v.cliente ?? v.empresa;
  const descricao = [quem, MODELO_TRABALHO[v.modelo], v.localizacao].filter(Boolean).join(" · ");
  return {
    title: `${v.titulo} · ${quem}`,
    description: `Vaga: ${v.titulo} — ${descricao}. Candidate-se pelo Retorno.`,
    openGraph: { title: `Vaga: ${v.titulo}`, description: `${descricao}. Candidate-se e acompanhe seu processo.`, type: "website", siteName: "Retorno", locale: "pt_BR" },
  };
}

export default async function VagaPublica({ params, searchParams }: PageProps<"/vaga/[slug]">) {
  const { slug } = await params;
  const sp = await searchParams;
  const origem = sp.origem === "linkedin" ? "linkedin" : "site";
  const v = await carregar(slug);
  return (
    <div className="min-h-dvh bg-fundo">
      <header className="bg-lateral px-5 py-4 text-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-2">
          <span className="flex items-center gap-2 font-bold"><span className="grid h-7 w-7 place-items-center rounded-md bg-pri text-[13px]">R</span>Retorno</span>
          {v && <span className="text-[13px] text-white/70">{v.empresa}</span>}
        </div>
      </header>
      <main className="mx-auto grid max-w-3xl gap-4 px-5 py-8">
        {!v ? (
          <section className="rounded-cartao border border-linha bg-cartao p-6">
            <h1 className="text-[20px] font-bold">Vaga indisponível</h1>
            <p className="mt-2 text-[14px] text-suave">Esta vaga foi encerrada ou não está mais recebendo candidaturas.</p>
          </section>
        ) : (
          <>
            <section className="rounded-cartao border border-linha bg-cartao p-6">
              <p className="text-[13.5px] font-semibold text-pri">{v.cliente ?? v.empresa}</p>
              <h1 className="mt-1 text-[26px] font-bold tracking-[-0.02em]">{v.titulo}</h1>
              <ul className="mt-3 flex flex-wrap gap-2 text-[13px]">
                <li className="rounded-md bg-claro px-2.5 py-1">{MODELO_TRABALHO[v.modelo]}</li>
                {v.localizacao && <li className="rounded-md bg-claro px-2.5 py-1">{v.localizacao}</li>}
                {faixaSalarial(v.salario_min, v.salario_max) && <li className="rounded-md bg-claro px-2.5 py-1">{faixaSalarial(v.salario_min, v.salario_max)}</li>}
                <li className="rounded-md bg-claro px-2.5 py-1 text-suave">Publicada em {dataCurta(v.aberta_em)}</li>
              </ul>
              {v.descricao && <p className="mt-5 whitespace-pre-line text-[15px] leading-relaxed">{v.descricao}</p>}
              {v.requisitos.length > 0 && (
                <div className="mt-5">
                  <h2 className="text-[15px] font-bold">O que buscamos</h2>
                  <ul className="mt-2 grid list-disc gap-1 pl-5 text-[14.5px]">{v.requisitos.map((r) => <li key={r}>{r}</li>)}</ul>
                </div>
              )}
            </section>
            <section className="rounded-cartao border border-linha bg-cartao p-6" aria-labelledby="cand">
              <h2 id="cand" className="text-[18px] font-bold">Candidate-se</h2>
              <p className="mb-5 mt-1 text-[13.5px] text-suave">Leva um minuto. Você recebe retorno sobre cada etapa — é o compromisso de quem usa o Retorno.</p>
              <div className="relative"><Formulario slug={slug} origem={origem} empresa={v.empresa} /></div>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
