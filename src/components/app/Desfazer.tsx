"use client";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";

type Aviso = { id: number; texto: string; desfazer?: () => Promise<void> };
const Ctx = createContext<(texto: string, desfazer?: () => Promise<void>) => void>(() => {});

/** Aviso no rodapé da tela com opção de desfazer. Fica de pé mesmo quando a página recarrega os dados. */
export function ProvedorDesfazer({ children }: { children: ReactNode }) {
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const mostrar = useCallback((texto: string, desfazer?: () => Promise<void>) => {
    if (timer.current) clearTimeout(timer.current);
    setAviso({ id: Date.now(), texto, desfazer });
  }, []);

  useEffect(() => {
    if (!aviso) return;
    timer.current = setTimeout(() => setAviso(null), 9000);
    return () => { if (timer.current) clearTimeout(timer.current); };
  }, [aviso]);

  return (
    <Ctx.Provider value={mostrar}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-center px-4">
        {aviso && (
          <div key={aviso.id} role="status" className="pointer-events-auto flex max-w-md items-center gap-4 rounded-xl bg-lateral px-4 py-3 text-[14px] text-white shadow-lg">
            <span>{aviso.texto}</span>
            {aviso.desfazer && (
              <button disabled={ocupado} className="font-semibold text-[#aab4ff] underline underline-offset-4 disabled:opacity-60"
                onClick={async () => {
                  setOcupado(true);
                  try { await aviso.desfazer!(); setAviso({ id: Date.now(), texto: "Desfeito." }); }
                  catch { setAviso({ id: Date.now(), texto: "Não foi possível desfazer." }); }
                  finally { setOcupado(false); }
                }}>
                Desfazer
              </button>
            )}
            <button aria-label="Fechar aviso" className="text-white/60 hover:text-white" onClick={() => setAviso(null)}>✕</button>
          </div>
        )}
      </div>
    </Ctx.Provider>
  );
}

export const useDesfazer = () => useContext(Ctx);
