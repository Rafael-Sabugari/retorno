import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

type Variante = "primario" | "secundario" | "perigo" | "fantasma";
const VAR: Record<Variante, string> = {
  primario: "bg-pri text-white hover:bg-pri-escuro border-pri shadow-[0_2px_6px_rgba(67,82,227,.25)]",
  secundario: "bg-cartao text-tinta border-linha hover:bg-claro",
  perigo: "bg-cartao text-atraso border-atraso/40 hover:bg-atraso-claro",
  fantasma: "bg-transparent text-tinta border-transparent hover:bg-claro",
};

export function Botao({ variante = "secundario", className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variante?: Variante }) {
  return (
    <button
      {...p}
      className={cx(
        "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border px-4 text-[13.5px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60",
        VAR[variante],
        className,
      )}
    />
  );
}

export function Campo({ rotulo, erro, ajuda, children, obrigatorio }: { rotulo: string; erro?: string; ajuda?: string; children: ReactNode; obrigatorio?: boolean }) {
  return (
    <label className="grid content-start gap-1.5 self-start">
      <span className="text-[13px] font-semibold text-tinta">
        {rotulo}
        {obrigatorio && <span className="text-atraso"> *</span>}
      </span>
      {children}
      {ajuda && !erro && <span className="text-[12.5px] text-suave">{ajuda}</span>}
      {erro && <span className="text-[12.5px] font-medium text-atraso">{erro}</span>}
    </label>
  );
}

const base = "w-full rounded-lg border border-linha bg-cartao px-3 text-[15px] text-tinta placeholder:text-suave/70 focus:border-pri focus:outline-none focus:ring-2 focus:ring-pri/20";
export const Entrada = ({ className, ...p }: InputHTMLAttributes<HTMLInputElement>) => <input {...p} className={cx(base, "min-h-11", className)} />;
export const Selecao = ({ className, ...p }: SelectHTMLAttributes<HTMLSelectElement>) => <select {...p} className={cx(base, "min-h-11", className)} />;
export const Texto = ({ className, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea {...p} className={cx(base, "min-h-24 py-2.5", className)} />;

export function Cartao({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cx("rounded-cartao border border-linha bg-cartao shadow-[0_1px_3px_rgba(16,24,40,.04)]", className)}>{children}</section>;
}

type Tom = "neutro" | "pri" | "ok" | "atencao" | "atraso";
const TOM: Record<Tom, string> = {
  neutro: "bg-claro text-suave",
  pri: "bg-pri-claro text-pri",
  ok: "bg-ok-claro text-ok",
  atencao: "bg-atencao-claro text-atencao",
  atraso: "bg-atraso-claro text-atraso",
};
export function Etiqueta({ tom = "neutro", children }: { tom?: Tom; children: ReactNode }) {
  return <span className={cx("inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[12px] font-semibold whitespace-nowrap", TOM[tom])}>{children}</span>;
}

export function Aviso({ tom = "atraso", children }: { tom?: "atraso" | "ok" | "pri"; children: ReactNode }) {
  const t = { atraso: "border-atraso/25 bg-atraso-claro text-atraso", ok: "border-ok/25 bg-ok-claro text-ok", pri: "border-pri/20 bg-pri-claro text-pri" }[tom];
  return <div role={tom === "atraso" ? "alert" : "status"} className={cx("rounded-lg border px-3.5 py-2.5 text-[13.5px] font-medium", t)}>{children}</div>;
}

export function CabecalhoPagina({ titulo, descricao, acoes }: { titulo: string; descricao?: string; acoes?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 className="text-[26px] font-bold tracking-[-0.02em] text-tinta">{titulo}</h1>
        {descricao && <p className="mt-1 text-[14px] text-suave">{descricao}</p>}
      </div>
      {acoes && <div className="flex flex-wrap gap-2">{acoes}</div>}
    </div>
  );
}

export { cx };
