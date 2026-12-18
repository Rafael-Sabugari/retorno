import { iniciais, PAPEIS, type Vinculo } from "@/lib/sessao";
import { trocarEmpresa } from "@/actions/workspace";

export function Topo({ nome, email, atual, vinculos }: { nome: string; email: string; atual: Vinculo; vinculos: Vinculo[] }) {
  return (
    <header className="sticky top-0 z-20 flex min-h-16 items-center justify-end gap-3 border-b border-linha bg-cartao/95 px-4 pl-16 backdrop-blur sm:px-8 lg:pl-8">
      <details className="relative">
        <summary className="flex cursor-pointer list-none items-center gap-2.5 rounded-lg px-2 py-1.5 hover:bg-claro">
          <span className="grid h-9 w-9 place-items-center rounded-full bg-pri text-[13px] font-semibold text-white">{iniciais(nome)}</span>
          <span className="hidden text-left sm:block">
            <span className="block text-[13.5px] font-semibold leading-tight">{nome}</span>
            <span className="block text-[12px] text-suave">{atual.empresa_nome} · {PAPEIS[atual.papel].nome}</span>
          </span>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
        </summary>
        <div className="absolute right-0 mt-2 w-72 rounded-xl border border-linha bg-cartao p-2 shadow-lg">
          <div className="border-b border-linha px-3 pb-3 pt-2">
            <div className="font-semibold">{nome}</div>
            <div className="text-[12.5px] text-suave">{email}</div>
          </div>
          {vinculos.length > 1 && (
            <div className="border-b border-linha py-2">
              <div className="px-3 pb-1 text-[11.5px] font-semibold uppercase tracking-wide text-suave">Trocar de empresa</div>
              {vinculos.map((v) => (
                <form key={v.empresa_id} action={trocarEmpresa}>
                  <input type="hidden" name="empresa_id" value={v.empresa_id} />
                  <button className={`flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-[13.5px] hover:bg-claro ${v.empresa_id === atual.empresa_id ? "font-semibold text-pri" : ""}`}>
                    {v.empresa_nome}<span className="text-[12px] text-suave">{PAPEIS[v.papel].nome}</span>
                  </button>
                </form>
              ))}
            </div>
          )}
          <form action="/auth/sair" method="post" className="pt-1">
            <button className="w-full rounded-md px-3 py-2 text-left text-[13.5px] font-medium text-atraso hover:bg-atraso-claro">Sair</button>
          </form>
        </div>
      </details>
    </header>
  );
}
