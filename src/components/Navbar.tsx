"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, Briefcase, TrendingUp, MoreHorizontal, Settings, LogOut, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { FabPedido } from "./FabPedido";
import { sair } from "@/app/login/actions";

const COMERCIAL_PATHS = ["/pedidos", "/vitrine", "/clientes", "/produtos", "/toppers"];

const NAV_LEFT = [
  { href: "/", label: "Início", icon: LayoutDashboard },
  { href: "/pedidos", label: "Comercial", icon: Briefcase },
];

const NAV_RIGHT = [
  { href: "/financeiro", label: "Financeiro", icon: TrendingUp },
  { href: "/configuracoes", label: "Extras", icon: MoreHorizontal },
];

function isNavActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  if (href === "/pedidos") {
    return COMERCIAL_PATHS.some((p) => pathname === p || pathname.startsWith(p + "/"));
  }
  return pathname === href || pathname.startsWith(href + "/");
}

export function Navbar() {
  const pathname = usePathname();

  const renderLink = ({ href, label, icon: Icon }: { href: string; label: string; icon: LucideIcon }) => {
    const active = isNavActive(pathname, href);
    return (
      <Link
        key={href}
        href={href}
        className={cn(
          "flex-1 flex flex-col items-center justify-center gap-0.5 py-2.5 text-[10px] font-medium transition-colors min-h-[52px]",
          active ? "text-brand-600" : "text-gray-400 hover:text-gray-600"
        )}
      >
        <Icon size={20} strokeWidth={active ? 2.5 : 1.75} />
        <span>{label}</span>
      </Link>
    );
  };

  return (
    <>
      <header className="bg-brand-600 text-white px-4 py-3 flex items-center gap-2 sticky top-0 z-40 shadow-sm">
        <span className="text-xl">🎂</span>
        <span className="font-semibold text-lg flex-1">Sandra Bolos</span>
        <Link
          href="/configuracoes"
          className={cn(
            "p-2 rounded-lg transition-colors min-h-[40px] min-w-[40px] flex items-center justify-center",
            pathname.startsWith("/configuracoes")
              ? "bg-brand-800 text-white"
              : "text-brand-200 hover:bg-brand-700 hover:text-white"
          )}
          aria-label="Configurações"
        >
          <Settings size={20} />
        </Link>
        <form action={sair}>
          <button
            type="submit"
            className="p-2 rounded-lg transition-colors min-h-[40px] min-w-[40px] flex items-center justify-center text-brand-200 hover:bg-brand-700 hover:text-white"
            aria-label="Sair"
            title="Sair"
          >
            <LogOut size={20} />
          </button>
        </form>
      </header>

      <nav
        className="fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-gray-200 shadow-[0_-1px_3px_rgba(0,0,0,0.06)]"
        style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
      >
        <div className="max-w-2xl mx-auto flex">
          {NAV_LEFT.map(renderLink)}
          {/* Center spacer — FAB floats above this slot via FabPedido */}
          <div className="flex-1 min-h-[52px]" aria-hidden="true" />
          {NAV_RIGHT.map(renderLink)}
        </div>
      </nav>

      <FabPedido />
    </>
  );
}
