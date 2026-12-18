"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const ABAS = [
  { href: "/configuracoes/empresa", rotulo: "Empresa e privacidade" },
  { href: "/configuracoes/usuarios", rotulo: "Usuários e permissões" },
  { href: "/configuracoes/etapas", rotulo: "Etapas do processo" },
];

export function AbasConfig() {
  const c = usePathname();
  return (
    <nav aria-label="Configurações" className="flex gap-1 overflow-x-auto overflow-y-hidden shadow-[inset_0_-1px_0_var(--color-linha)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {ABAS.map((a) => {
        const on = c === a.href;
        return (
          <Link key={a.href} href={a.href} aria-current={on ? "page" : undefined}
            className={`whitespace-nowrap border-b-2 px-3 py-2.5 text-[13.5px] font-semibold ${on ? "border-pri text-pri" : "border-transparent text-suave hover:text-tinta"}`}>
            {a.rotulo}
          </Link>
        );
      })}
    </nav>
  );
}
