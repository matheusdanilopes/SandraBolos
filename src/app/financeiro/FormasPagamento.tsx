import { Banknote, CircleHelp, CreditCard, QrCode } from "lucide-react";
import type { ReactNode } from "react";
import { formatCurrency } from "@/lib/utils";
import { TIPO_PAGAMENTO_LABELS, type ResumoPagamentos, type TipoPagamento } from "@/lib/pagamentos";

const ICONES: Record<TipoPagamento, ReactNode> = {
  pix: <QrCode size={14} />,
  dinheiro: <Banknote size={14} />,
  cartao_vista: <CreditCard size={14} />,
  cartao_parcelado: <CreditCard size={14} />,
};

interface Props {
  resumo: ResumoPagamentos;
  periodoLabel: string;
  /** Falha ao ler os pagamentos: sem isso tudo apareceria como "não informado". */
  erro: string | null;
}

/** Receita do período aberta por forma de pagamento. */
export function FormasPagamento({ resumo, periodoLabel, erro }: Props) {
  const { formas, naoInformado, excedente, juros } = resumo;
  const total = formas.reduce((acc, f) => acc + f.total, 0) + naoInformado.total;
  if (total === 0 && !erro) return null;

  return (
    <section className="card p-4 space-y-3" aria-label="Formas de pagamento">
      <div>
        <h2 className="font-semibold text-sm text-gray-700">Formas de pagamento</h2>
        <p className="text-[11px] text-gray-400 mt-0.5">
          Pedidos entregues em {periodoLabel} — parcelado conta inteiro no mês da entrega
        </p>
      </div>

      {erro ? (
        <p className="text-xs text-orange-700 bg-orange-50 border border-orange-100 rounded-lg px-3 py-2">{erro}</p>
      ) : (
        <>
          <ul className="space-y-2.5">
            {formas.map((f) => (
              <Linha
                key={f.tipo}
                icone={ICONES[f.tipo]}
                rotulo={TIPO_PAGAMENTO_LABELS[f.tipo]}
                pedidos={f.pedidos}
                valor={f.total}
                total={total}
                corBarra="bg-emerald-400"
              />
            ))}
            {naoInformado.total > 0 && (
              <Linha
                icone={<CircleHelp size={14} className="text-orange-400" />}
                rotulo="Não informado"
                pedidos={naoInformado.pedidos}
                valor={naoInformado.total}
                total={total}
                corBarra="bg-orange-300"
              />
            )}
          </ul>
          {juros > 0 && (
            <p className="flex items-baseline justify-between gap-3 border-t border-gray-100 pt-2.5 text-xs text-gray-500">
              <span>Juros pagos pelos clientes — não entram na receita</span>
              <span className="flex-shrink-0 font-medium tabular-nums">{formatCurrency(juros)}</span>
            </p>
          )}
          {excedente > 0 && (
            <p className="text-xs text-orange-700 bg-orange-50 border border-orange-100 rounded-lg px-3 py-2">
              {formatCurrency(excedente)} em pagamentos passam do valor cobrado nos pedidos, então a
              soma acima fica maior que a receita. Confira os valores nos pedidos.
            </p>
          )}
        </>
      )}
    </section>
  );
}

function Linha({
  icone,
  rotulo,
  pedidos,
  valor,
  total,
  corBarra,
}: {
  icone: ReactNode;
  rotulo: string;
  pedidos: number;
  valor: number;
  total: number;
  corBarra: string;
}) {
  const pct = total > 0 ? Math.round((valor / total) * 100) : 0;
  return (
    <li className={valor === 0 ? "opacity-50" : undefined}>
      <div className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-2 min-w-0 text-sm text-gray-700">
          <span className="text-gray-400">{icone}</span>
          {rotulo}
          <span className="text-[11px] text-gray-400">
            {pedidos} pedido{pedidos !== 1 ? "s" : ""}
          </span>
        </span>
        <span className="flex-shrink-0 text-sm font-semibold text-gray-800 tabular-nums">
          {formatCurrency(valor)}
          <span className="inline-block w-9 text-right text-[11px] font-normal text-gray-400">{pct}%</span>
        </span>
      </div>
      <div className="h-1 rounded-full bg-gray-100 mt-1 overflow-hidden" aria-hidden>
        <div className={`h-full ${corBarra}`} style={{ width: `${pct}%` }} />
      </div>
    </li>
  );
}
