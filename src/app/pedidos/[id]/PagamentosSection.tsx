"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { adicionarPagamentoAction, removerPagamentoAction } from "./pagamentosActions";
import { ConfirmacaoInline } from "@/components/ConfirmacaoInline";
import { mensagemErro } from "@/lib/erros";
import { formatCurrency, formatDate } from "@/lib/utils";
import {
  MAX_PARCELAS,
  TIPOS_PAGAMENTO,
  TIPO_PAGAMENTO_LABELS,
  arredondar,
  rotuloDoPagamento,
  totalComTaxa,
  totalPago,
  type TipoPagamento,
} from "@/lib/pagamentos";
import type { PagamentoPedido, TaxaParcelamento } from "@/types/database";

interface Props {
  pedidoId: string;
  pagamentos: PagamentoPedido[];
  /** Valor do pedido: o cobrado depois da entrega, o estimado antes dela. */
  valorPedido: number | null;
  /** Juros por número de parcelas, cadastrados em Configurações. */
  taxas: TaxaParcelamento[];
  hoje: string;
  /** Pedido cancelado só mostra (e deixa apagar) o que já estava registrado. */
  podeAdicionar: boolean;
  /** Falha ao ler os pagamentos — sem isso a lista vazia pareceria "nada pago". */
  erroLeitura: string | null;
}

export function PagamentosSection({
  pedidoId,
  pagamentos,
  valorPedido,
  taxas,
  hoje,
  podeAdicionar,
  erroLeitura,
}: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [aberto, setAberto] = useState(false);
  const [tipo, setTipo] = useState<TipoPagamento | null>(null);
  const [parcelas, setParcelas] = useState(2);
  // null = ninguém mexeu: o campo acompanha o que falta receber.
  const [valorDigitado, setValorDigitado] = useState<string | null>(null);
  // null = ninguém mexeu: o total sai da taxa das parcelas escolhidas.
  const [totalDigitado, setTotalDigitado] = useState<string | null>(null);
  const [data, setData] = useState(hoje);
  const [erro, setErro] = useState("");
  const [removendoId, setRemovendoId] = useState<string | null>(null);

  const pago = totalPago(pagamentos);
  const falta = valorPedido != null ? arredondar(valorPedido - pago) : null;
  const valor = valorDigitado ?? (falta != null && falta > 0 ? falta.toFixed(2) : "");
  const valorNumero = parseFloat(valor);
  const parcelado = tipo === "cartao_parcelado";
  const taxaDe = (n: number) => taxas.find((t) => t.parcelas === n)?.percentual ?? null;
  const taxa = taxaDe(parcelas);
  const totalCalculado = valorNumero > 0 ? totalComTaxa(valorNumero, taxa ?? 0) : null;
  const totalCampo = totalDigitado ?? totalCalculado?.toFixed(2) ?? "";
  const totalCliente = parcelado ? parseFloat(totalCampo) : valorNumero;
  const juros = arredondar(totalCliente - valorNumero);
  const totalMenor = juros < 0;
  const podeSalvar = tipo != null && valorNumero > 0 && juros >= 0 && data !== "";

  function fecharFormulario() {
    setAberto(false);
    setTipo(null);
    setParcelas(2);
    setValorDigitado(null);
    setTotalDigitado(null);
    setData(hoje);
    setErro("");
  }

  function salvar() {
    if (!tipo) return;
    setErro("");
    startTransition(async () => {
      try {
        const result = await adicionarPagamentoAction(pedidoId, {
          forma: tipo === "cartao_vista" || tipo === "cartao_parcelado" ? "cartao" : tipo,
          parcelas: parcelado ? parcelas : 1,
          valor: valorNumero,
          juros: parcelado ? juros : 0,
          data,
        });
        if (result.error) {
          setErro(result.error);
          return;
        }
        fecharFormulario();
        // A revalidação da action nem sempre chega à tela; sem o refresh o
        // pagamento gravado podia não aparecer, e a pessoa lançaria de novo.
        router.refresh();
      } catch (e) {
        setErro(mensagemErro(e));
      }
    });
  }

  function remover(id: string) {
    setErro("");
    startTransition(async () => {
      try {
        const result = await removerPagamentoAction(id, pedidoId);
        if (result.error) {
          setErro(result.error);
          return;
        }
        setRemovendoId(null);
        router.refresh();
      } catch (e) {
        setErro(mensagemErro(e));
      }
    });
  }

  return (
    <div className="card p-4 space-y-3">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-semibold text-sm text-gray-700">Pagamento</h2>
        {!erroLeitura && pagamentos.length > 0 && (
          <span className="text-xs text-gray-500 tabular-nums">
            {formatCurrency(pago)}
            {valorPedido != null && ` de ${formatCurrency(valorPedido)}`}
          </span>
        )}
      </div>

      {erroLeitura ? (
        <p className="text-xs text-orange-700 bg-orange-50 border border-orange-100 rounded-lg px-3 py-2">
          {erroLeitura}
        </p>
      ) : (
        <>
          {pagamentos.length === 0 && !aberto && (
            <p className="text-xs text-gray-400">Nenhum pagamento registrado.</p>
          )}

          {pagamentos.length > 0 && (
            <ul className="divide-y divide-gray-100">
              {pagamentos.map((p) => (
                <li key={p.id} className="py-1.5">
                  {removendoId === p.id ? (
                    <ConfirmacaoInline
                      titulo="Remover este pagamento?"
                      descricao={`${rotuloDoPagamento(p)} de ${formatCurrency(p.valor)} sai do pedido e do financeiro.`}
                      rotuloConfirmar="Sim, remover"
                      rotuloProcessando="Removendo..."
                      processando={isPending}
                      erro={erro}
                      onConfirmar={() => remover(p.id)}
                      onVoltar={() => { setRemovendoId(null); setErro(""); }}
                    />
                  ) : (
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-gray-800">{rotuloDoPagamento(p)}</p>
                        <p className="text-xs text-gray-400">
                          {formatDate(p.data)}
                          {!!p.juros &&
                            ` · cliente pagou ${formatCurrency(p.valor + p.juros)} (juros de ${formatCurrency(p.juros)})`}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 flex-shrink-0">
                        <span className="text-sm font-semibold text-emerald-700 tabular-nums">
                          {formatCurrency(p.valor)}
                        </span>
                        <button
                          type="button"
                          onClick={() => { fecharFormulario(); setRemovendoId(p.id); }}
                          disabled={isPending}
                          aria-label={`Remover pagamento de ${formatCurrency(p.valor)} (${rotuloDoPagamento(p)})`}
                          className="w-11 h-11 -mr-3 flex items-center justify-center text-gray-300 hover:text-red-500 transition-colors"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}

          {podeAdicionar && pagamentos.length > 0 && falta != null && falta !== 0 && (
            <p className="text-xs font-medium text-orange-600">
              {falta > 0
                ? `Falta receber ${formatCurrency(falta)}`
                : `${formatCurrency(-falta)} a mais que o valor do pedido — confira os valores`}
            </p>
          )}

          {podeAdicionar && !aberto && (
            <button
              type="button"
              onClick={() => { setRemovendoId(null); setErro(""); setAberto(true); }}
              className="btn-secondary w-full flex items-center justify-center gap-1.5 text-sm"
            >
              <Plus size={14} /> Registrar pagamento
            </button>
          )}

          {podeAdicionar && aberto && (
            <div className="space-y-3 border-t border-gray-100 pt-3">
              <div role="group" aria-label="Forma de pagamento" className="grid grid-cols-2 gap-2">
                {TIPOS_PAGAMENTO.map((t) => (
                  <button
                    key={t}
                    type="button"
                    aria-pressed={tipo === t}
                    onClick={() => setTipo(t)}
                    className={`min-h-[44px] px-2 rounded-lg border text-sm font-medium transition-colors ${
                      tipo === t
                        ? "bg-brand-600 border-brand-600 text-white"
                        : "bg-white border-gray-300 text-gray-700 hover:bg-gray-50"
                    }`}
                  >
                    {TIPO_PAGAMENTO_LABELS[t]}
                  </button>
                ))}
              </div>

              {parcelado && (
                <div>
                  <label className="label" htmlFor="pagamento-parcelas">Parcelas</label>
                  <select
                    id="pagamento-parcelas"
                    className="input bg-white"
                    value={parcelas}
                    onChange={(e) => { setParcelas(Number(e.target.value)); setTotalDigitado(null); }}
                  >
                    {Array.from({ length: MAX_PARCELAS - 1 }, (_, i) => i + 2).map((n) => (
                      <option key={n} value={n}>
                        {n}x
                        {valorNumero > 0 &&
                          ` de ${formatCurrency(
                            (n === parcelas && totalCliente > 0
                              ? totalCliente
                              : totalComTaxa(valorNumero, taxaDe(n) ?? 0)) / n
                          )}`}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="label" htmlFor="pagamento-valor">Valor (R$)</label>
                  <input
                    id="pagamento-valor"
                    className="input"
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0"
                    value={valor}
                    onChange={(e) => { setValorDigitado(e.target.value); setTotalDigitado(null); }}
                  />
                </div>
                <div>
                  <label className="label" htmlFor="pagamento-data">Data</label>
                  <input
                    id="pagamento-data"
                    className="input"
                    type="date"
                    value={data}
                    onChange={(e) => setData(e.target.value)}
                  />
                </div>
              </div>

              {parcelado && (
                <div>
                  <label className="label" htmlFor="pagamento-total-juros">Total com juros (R$)</label>
                  <input
                    id="pagamento-total-juros"
                    className="input"
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0"
                    value={totalCampo}
                    onChange={(e) => setTotalDigitado(e.target.value)}
                    aria-describedby="pagamento-juros-dica"
                  />
                  <p
                    id="pagamento-juros-dica"
                    className={`text-[11px] mt-1 ${totalMenor ? "text-red-600" : "text-gray-400"}`}
                  >
                    {totalMenor
                      ? "O total com juros não pode ser menor que o valor."
                      : juros > 0
                        ? `Juros de ${formatCurrency(juros)}${
                            totalDigitado === null && taxa !== null ? ` (${taxa.toLocaleString("pt-BR")}%)` : ""
                          }, pagos pelo cliente — não entram no valor do pedido.`
                        : "Sem juros."}
                  </p>
                  {taxa === null && (
                    <p className="text-[11px] mt-1 text-orange-600">
                      A taxa de {parcelas}x não está cadastrada.{" "}
                      <Link href="/configuracoes" className="underline font-medium">Cadastrar em Configurações</Link>{" "}
                      ou informe o total da maquininha acima.
                    </p>
                  )}
                </div>
              )}

              {erro && <p className="text-sm text-red-600">{erro}</p>}

              <div className="flex gap-2">
                <button type="button" onClick={fecharFormulario} disabled={isPending} className="btn-secondary flex-1 text-sm">
                  Cancelar
                </button>
                <button type="button" onClick={salvar} disabled={isPending || !podeSalvar} className="btn-primary flex-1 text-sm">
                  {isPending ? "Salvando..." : "Salvar"}
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
