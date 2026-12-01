"use client";

import { usePathname } from "next/navigation";
import { Navbar } from "./Navbar";
import { PeriodoBar } from "./PeriodoBar";
import { ComercialTabs } from "./ComercialTabs";
import { InstalarApp } from "./InstalarApp";
import { PeriodoTransicaoProvider, usePeriodoTransicao } from "./PeriodoTransicao";
import type { PeriodoPreset } from "@/lib/periodo";

// Páginas sem a navegação e o convite de instalação do app (cardápio dos clientes e login)
const PAGINAS_PUBLICAS = ["/cardapio", "/login"];

interface Props {
  preset: PeriodoPreset;
  de?: string;
  ate?: string;
  children: React.ReactNode;
}

export function AppShell({ preset, de, ate, children }: Props) {
  const pathname = usePathname();

  if (PAGINAS_PUBLICAS.some((p) => pathname === p || pathname.startsWith(p + "/"))) {
    return <>{children}</>;
  }

  return (
    <PeriodoTransicaoProvider>
      <div className="min-h-screen flex flex-col">
        <Navbar />
        <PeriodoBar preset={preset} de={de} ate={ate} />
        <ComercialTabs />
        <Conteudo>{children}</Conteudo>
      </div>
      <InstalarApp />
    </PeriodoTransicaoProvider>
  );
}

/** Enquanto o período troca, o conteúdo antigo fica esmaecido e sem toque. */
function Conteudo({ children }: { children: React.ReactNode }) {
  const { trocando } = usePeriodoTransicao();
  return (
    <main
      aria-busy={trocando}
      className={`flex-1 max-w-2xl mx-auto w-full px-4 pb-28 transition-opacity duration-200 ${
        trocando ? "opacity-50 pointer-events-none" : ""
      }`}
    >
      {children}
    </main>
  );
}
