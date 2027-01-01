"use client";

import { useState, useTransition } from "react";
import { CreditCard } from "lucide-react";
import { salvarTaxasParcelamentoAction } from "./actions";
import { mensagemErro } from "@/lib/erros";
import { MAX_PARCELAS, totalComTaxa } from "@/lib/pagamentos";
import { formatCurrency } from "@/lib/utils";
import type { TaxaParcelamento } from "@/types/database";

const PARCELAS = Array.from({ length: MAX_PARCELAS - 1 }, (_, i) => i + 2);

export function TaxasParcelamentoSection({
  taxas,
  erroLeitura,
}: {
  taxas: TaxaParcelamento[];
  /** Salvar por cima de uma leitura que falhou apagaria as taxas cadastradas. */
  erroLeitura: boolean;
}) {
  const [campos, setCampos] = useState<Record<number, string>>(() =>
    Object.fromEntries(
      PARCELAS.map((n) => [n, taxas.find((t) => t.parcelas === n)?.percentual?.toString() ?? ""])
    )
  );
  const [salvo, setSalvo] = useState(false);
  const [erro, setErro] = useState("");
  const [isPending, startTransition] = useTransition();

  function salvar() {
    setErro("");
    startTransition(async () => {
      try {
        const res = await salvarTaxasParcelamentoAction(
          PARCELAS.map((n) => ({
            parcelas: n,
            percentual: campos[n] === "" ? null : parseFloat(campos[n]),
          }))
        );
        if (res.error) setErro(res.error);
        else setSalvo(true);
      } catch (e) {
        setErro(mensagemErro(e));
      }
    });
  }

  return (
    <div className="card p-4 space-y-4">
      <div>
        <div className="flex items-center gap-2 mb-1">
          <CreditCard size={15} className="text-brand-600" />
          <h2 className="font-semibold text-sm text-gray-800">Juros do cartão parcelado</h2>
        </div>
        <p className="text-xs text-gray-500">
          Juros totais, em %, que o cliente paga em cada número de parcelas. O pedido calcula o
          total sozinho.
        </p>
      </div>

      {erroLeitura ? (
        <p className="text-xs text-orange-700 bg-orange-50 border border-orange-100 rounded-lg px-3 py-2">
          Não foi possível carregar as taxas. Se for o primeiro uso, rode a migração 021 no SQL
          Editor do Supabase.
        </p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-x-3 gap-y-2.5">
            {PARCELAS.map((n) => {
              const taxa = parseFloat(campos[n]);
              return (
                <div key={n}>
                  <label className="label text-xs" htmlFor={`taxa-${n}`}>{n}x (%)</label>
                  <input
                    id={`taxa-${n}`}
                    className="input text-sm"
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0"
                    max="100"
                    placeholder="Não cadastrada"
                    value={campos[n]}
                    onChange={(e) => {
                      setCampos((prev) => ({ ...prev, [n]: e.target.value }));
                      setSalvo(false);
                    }}
                  />
                  {taxa >= 0 && (
                    <p className="text-[10px] text-gray-400 mt-0.5">
                      R$ 100 vira {formatCurrency(totalComTaxa(100, taxa))}
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          {erro && <p className="text-sm text-red-600">{erro}</p>}

          <button onClick={salvar} disabled={isPending} className="btn-primary w-full text-sm">
            {isPending ? "Salvando..." : salvo ? "Salvo!" : "Salvar taxas"}
          </button>
        </>
      )}
    </div>
  );
}
