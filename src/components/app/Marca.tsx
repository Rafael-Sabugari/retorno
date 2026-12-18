export function Marca({ claro = true, compacta = false }: { claro?: boolean; compacta?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-2 font-bold tracking-[-0.02em] ${claro ? "text-white" : "text-tinta"} ${compacta ? "text-[17px]" : "text-[20px]"}`}>
      <svg width={compacta ? 22 : 26} height={compacta ? 22 : 26} viewBox="0 0 26 26" aria-hidden="true">
        <rect width="26" height="26" rx="7" fill="#4352e3" />
        <path d="M8 19V9.5h5.2a3.3 3.3 0 0 1 .6 6.55L17 19" fill="none" stroke="#fff" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      Retorno
    </span>
  );
}
