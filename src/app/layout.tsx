import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Retorno", template: "%s · Retorno" },
  description: "Processos seletivos transparentes: cada candidato sabe quando terá notícias.",
};

export const viewport: Viewport = { themeColor: "#0f1a33" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className="h-full antialiased">
      <body className="min-h-full bg-fundo font-sans text-[14px] leading-normal">{children}</body>
    </html>
  );
}
