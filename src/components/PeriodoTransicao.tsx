"use client";

import { createContext, useContext, useTransition, type ReactNode, type TransitionStartFunction } from "react";

interface Transicao {
  trocando: boolean;
  iniciar: TransitionStartFunction;
}

const Contexto = createContext<Transicao | null>(null);

/**
 * Estado da troca de período compartilhado entre o seletor (na barra do
 * layout) e o conteúdo da página.
 *
 * A troca é uma transição: a tela antiga fica visível até a nova chegar do
 * servidor. Sem avisar o conteúdo, o seletor já mostrava o mês novo enquanto
 * os números ainda eram do mês anterior — parecia dado errado.
 */
export function PeriodoTransicaoProvider({ children }: { children: ReactNode }) {
  const [trocando, iniciar] = useTransition();
  return <Contexto.Provider value={{ trocando, iniciar }}>{children}</Contexto.Provider>;
}

export function usePeriodoTransicao(): Transicao {
  const ctx = useContext(Contexto);
  if (!ctx) throw new Error("usePeriodoTransicao fora de PeriodoTransicaoProvider");
  return ctx;
}
