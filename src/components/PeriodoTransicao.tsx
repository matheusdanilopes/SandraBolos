"use client";

import { createContext, useContext, useState, useTransition, type ReactNode } from "react";
import { getPeriodoRange, type PeriodoRange, type SelecaoPeriodo } from "@/lib/periodo";
import { setPeriodoCookie } from "@/app/actions/periodo";

interface FiltroPeriodo {
  /** Filtro escolhido — já o novo, mesmo antes de o servidor responder. */
  selecao: SelecaoPeriodo;
  periodo: PeriodoRange;
  /** Verdadeiro enquanto a página com o período novo vem do servidor. */
  trocando: boolean;
  aplicar: (nova: SelecaoPeriodo) => void;
}

const Contexto = createContext<FiltroPeriodo | null>(null);

/**
 * O filtro de período da barra superior, compartilhado com o resto da tela.
 *
 * O seletor (no layout) e o calendário da Dashboard leem e mudam o mesmo
 * filtro. A troca é uma transição: a tela antiga fica visível até a nova chegar
 * do servidor, e `trocando` avisa o conteúdo para não mostrar o mês novo no
 * seletor com os números do mês anterior.
 */
export function PeriodoTransicaoProvider({
  preset,
  de,
  ate,
  children,
}: SelecaoPeriodo & { children: ReactNode }) {
  const [trocando, iniciar] = useTransition();
  const [selecao, setSelecao] = useState<SelecaoPeriodo>({ preset, de, ate });

  // O cookie do servidor é a verdade: quando a página volta com outro período
  // (outra aba, outro aparelho), a seleção acompanha.
  const chaveServidor = `${preset}|${de ?? ""}|${ate ?? ""}`;
  const [chaveAnterior, setChaveAnterior] = useState(chaveServidor);
  if (chaveAnterior !== chaveServidor) {
    setChaveAnterior(chaveServidor);
    setSelecao({ preset, de, ate });
  }

  function aplicar(nova: SelecaoPeriodo) {
    setSelecao(nova);
    // Gravar o cookie numa server action já faz o Next renderizar a página de
    // novo com o período novo, na mesma resposta — não precisa de refresh.
    iniciar(async () => {
      await setPeriodoCookie(nova.preset, nova.de, nova.ate);
    });
  }

  const periodo = getPeriodoRange(selecao.preset, selecao.de, selecao.ate);

  return (
    <Contexto.Provider value={{ selecao, periodo, trocando, aplicar }}>{children}</Contexto.Provider>
  );
}

export function usePeriodoFiltro(): FiltroPeriodo {
  const ctx = useContext(Contexto);
  if (!ctx) throw new Error("usePeriodoFiltro fora de PeriodoTransicaoProvider");
  return ctx;
}
