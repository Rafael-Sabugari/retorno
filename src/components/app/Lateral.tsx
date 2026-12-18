"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Marca } from "./Marca";

type Item = { href: string; rotulo: string; icone: ReactNode; contador?: number };

const I = {
  inicio: <path d="M3 11 12 4l9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  vagas: <><rect x="3" y="7" width="18" height="13" rx="2" /><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18" /></>,
  retornos: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  pendencias: <><path d="M9 11l2 2 4-4" /><rect x="4" y="4" width="16" height="16" rx="2" /></>,
  candidatos: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14.5a6.5 6.5 0 0 1 3.5 5.5" /></>,
  mensagens: <><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" /></>,
  modelos: <><path d="M4 5h16v11H8l-4 4z" /><path d="M8 9h8M8 12h5" /></>,
  clientes: <><path d="M3 21V7l9-4 9 4v14" /><path d="M9 21v-6h6v6M8 10h.01M12 10h.01M16 10h.01" /></>,
  config: <><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1" /></>,
};
const Svg = ({ children }: { children: ReactNode }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);

export function Lateral({ plano, papel, consultoria, naoLidas = 0 }: { plano: string; papel: "admin" | "recrutador" | "gestor"; consultoria: boolean; naoLidas?: number }) {
  const equipe = papel !== "gestor";
  const PRINCIPAL: Item[] = [
    { href: "/inicio", rotulo: "Início", icone: <Svg>{I.inicio}</Svg> },
    { href: "/retornos", rotulo: "Retornos", icone: <Svg>{I.retornos}</Svg> },
    { href: "/pendencias", rotulo: "Pendências", icone: <Svg>{I.pendencias}</Svg> },
    ...(equipe ? [{ href: "/mensagens", rotulo: "Mensagens", icone: <Svg>{I.mensagens}</Svg>, contador: naoLidas }] : []),
    { href: "/vagas", rotulo: equipe ? "Vagas" : "Minhas vagas", icone: <Svg>{I.vagas}</Svg> },
    ...(equipe ? [{ href: "/candidatos", rotulo: "Candidatos", icone: <Svg>{I.candidatos}</Svg> }] : []),
    ...(equipe ? [{ href: "/modelos", rotulo: "Modelos", icone: <Svg>{I.modelos}</Svg> }] : []),
    ...(equipe && consultoria ? [{ href: "/clientes", rotulo: "Clientes", icone: <Svg>{I.clientes}</Svg> }] : []),
  ];
  const RODAPE: Item[] = papel === "admin" ? [{ href: "/configuracoes", rotulo: "Configurações", icone: <Svg>{I.config}</Svg> }] : [];
  const caminho = usePathname();
  // O menu (celular) fica aberto só na página em que foi aberto: navegar fecha sozinho.
  const [abertoEm, setAbertoEm] = useState<string | null>(null);
  const aberta = abertoEm === caminho;
  const setAberta = (v: boolean) => setAbertoEm(v ? caminho : null);
  useEffect(() => {
    if (!aberta) return;
    const fechar = (e: KeyboardEvent) => { if (e.key === "Escape") setAbertoEm(null); };
    window.addEventListener("keydown", fechar);
    return () => window.removeEventListener("keydown", fechar);
  }, [aberta]);

  const link = (i: Item) => {
    const ativo = caminho === i.href || caminho.startsWith(i.href + "/");
    return (
      <Link key={i.href} href={i.href} aria-current={ativo ? "page" : undefined}
        className={`flex min-h-10 items-center gap-3 rounded-lg px-3 text-[14px] font-medium transition-colors ${ativo ? "bg-lateral-ativo text-white" : "text-[#c3cbe0] hover:bg-white/5 hover:text-white"}`}>
        {i.icone}<span className="flex-1">{i.rotulo}</span>
        {!!i.contador && <span className="rounded-full bg-pri px-1.5 py-0.5 text-[11px] font-bold text-white" aria-label={`${i.contador} não lidas`}>{i.contador > 99 ? "99+" : i.contador}</span>}
      </Link>
    );
  };

  return (
    <>
      <button onClick={() => setAberta(true)} aria-label="Abrir menu" aria-expanded={aberta} aria-controls="menu-lateral" className="fixed left-3 top-3 z-30 grid h-10 w-10 place-items-center rounded-lg border border-linha bg-cartao lg:hidden">
        <Svg><path d="M4 7h16M4 12h16M4 17h16" /></Svg>
      </button>
      {aberta && <div className="fixed inset-0 z-30 bg-lateral/50 lg:hidden" onClick={() => setAberta(false)} />}
      <aside id="menu-lateral" className={`fixed inset-y-0 left-0 z-40 flex w-[240px] flex-col bg-lateral px-3 py-5 transition-transform lg:sticky lg:top-0 lg:h-dvh lg:translate-x-0 ${aberta ? "translate-x-0" : "-translate-x-full"}`}>
        <div className="mb-7 flex items-center justify-between px-3">
          <Marca compacta />
          <button onClick={() => setAberta(false)} aria-label="Fechar menu" className="grid h-9 w-9 place-items-center rounded-lg text-[#c3cbe0] hover:bg-white/10 lg:hidden">✕</button>
        </div>
        <nav aria-label="Principal" className="grid gap-1">{PRINCIPAL.map(link)}</nav>
        <div className="mt-auto grid gap-3">
          {RODAPE.length > 0 && <nav aria-label="Conta" className="grid gap-1">{RODAPE.map(link)}</nav>}
          <div className="rounded-lg bg-white/5 px-3 py-3 text-[12.5px] text-[#c3cbe0]">
            <div className="font-semibold text-white">Plano {plano === "gratuito" ? "Gratuito" : plano}</div>
            <div className="mt-0.5">Em fase de testes</div>
          </div>
        </div>
      </aside>
    </>
  );
}
