"use client";

import type { ReactNode } from "react";
import { AlertTriangle, Loader2 } from "lucide-react";

interface Props {
  titulo: string;
  /** O que acontece se confirmar — o que some, o que volta, se dá para desfazer. */
  descricao: ReactNode;
  rotuloConfirmar: string;
  rotuloProcessando: string;
  processando: boolean;
  erro?: string;
  onConfirmar: () => void;
  onVoltar: () => void;
}

/**
 * Confirmação no próprio cartão, no padrão das exclusões do app (cliente,
 * pedido): quadro vermelho com "Voltar" e a ação por extenso. Substitui o
 * `confirm()` do navegador, que mostra uma caixa genérica com o endereço do site.
 */
export function ConfirmacaoInline({
  titulo,
  descricao,
  rotuloConfirmar,
  rotuloProcessando,
  processando,
  erro,
  onConfirmar,
  onVoltar,
}: Props) {
  return (
    <div className="rounded-xl border border-red-200 bg-red-50 p-3 space-y-3">
      <div className="flex items-start gap-2">
        <AlertTriangle size={15} className="text-red-500 flex-shrink-0 mt-0.5" />
        <div>
          <p className="text-sm text-red-800 font-semibold">{titulo}</p>
          <p className="text-xs text-red-600 mt-0.5">{descricao}</p>
        </div>
      </div>
      {erro && <p className="text-xs text-red-700 font-medium">{erro}</p>}
      <div className="flex gap-2">
        <button type="button" onClick={onVoltar} disabled={processando} className="btn-secondary flex-1 text-sm">
          Voltar
        </button>
        <button
          type="button"
          onClick={onConfirmar}
          disabled={processando}
          className="flex-1 bg-red-600 hover:bg-red-700 text-white text-sm px-4 rounded-xl font-medium transition-colors disabled:opacity-50 min-h-[44px] flex items-center justify-center gap-2"
        >
          {processando ? (
            <>
              <Loader2 size={13} className="animate-spin" /> {rotuloProcessando}
            </>
          ) : (
            rotuloConfirmar
          )}
        </button>
      </div>
    </div>
  );
}
