import { Marca } from "@/components/app/Marca";

export default function LayoutAuth({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-dvh flex-col bg-fundo">
      <header className="bg-lateral px-5 py-4 sm:px-8">
        <Marca />
      </header>
      <main className="flex flex-1 items-start justify-center px-4 py-10 sm:py-16">
        <div className="w-full max-w-[420px]">{children}</div>
      </main>
    </div>
  );
}
