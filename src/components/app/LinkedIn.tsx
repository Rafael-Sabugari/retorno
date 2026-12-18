/** Link para o perfil do LinkedIn (abre em nova aba). */
export function urlLinkedin(v: string | null | undefined) {
  if (!v) return null;
  const t = v.trim();
  const u = /^https?:\/\//i.test(t) ? t : `https://${t.replace(/^\/+/, "")}`;
  try { const h = new URL(u).hostname; return /(^|\.)linkedin\.com$/i.test(h) ? u : null; } catch { return null; }
}

export function LinkLinkedin({ url, nome, comTexto = false, className = "" }: { url: string | null | undefined; nome: string; comTexto?: boolean; className?: string }) {
  const href = urlLinkedin(url);
  if (!href) return null;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" aria-label={`Perfil de ${nome} no LinkedIn (abre em nova aba)`} title="Abrir perfil no LinkedIn"
      className={`relative z-10 inline-flex items-center gap-1.5 rounded-md text-[#0a66c2] hover:opacity-80 ${className}`}>
      <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden fill="currentColor"><path d="M20.45 20.45h-3.56v-5.57c0-1.33-.03-3.04-1.85-3.04-1.86 0-2.14 1.45-2.14 2.94v5.67H9.34V9h3.42v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46zM5.34 7.43a2.07 2.07 0 1 1 0-4.13 2.07 2.07 0 0 1 0 4.13zM7.12 20.45H3.56V9h3.56zM22.22 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.73C24 .77 23.2 0 22.22 0z"/></svg>
      {comTexto && <span className="text-[13.5px] font-semibold">Perfil no LinkedIn</span>}
    </a>
  );
}
