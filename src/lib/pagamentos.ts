import { formatCurrency } from "@/lib/utils";
import type { PagamentoPedido } from "@/types/database";

/**
 * Como o pagamento aparece para quem usa. No banco, cartão é uma forma só com o
 * número de parcelas; na tela, à vista e parcelado são escolhas separadas.
 */
export type TipoPagamento = "pix" | "dinheiro" | "cartao_vista" | "cartao_parcelado";

export const TIPOS_PAGAMENTO: TipoPagamento[] = ["pix", "dinheiro", "cartao_vista", "cartao_parcelado"];

export const TIPO_PAGAMENTO_LABELS: Record<TipoPagamento, string> = {
  pix: "Pix",
  dinheiro: "Dinheiro",
  cartao_vista: "Cartão à vista",
  cartao_parcelado: "Cartão parcelado",
};

export const MAX_PARCELAS = 12;

type Pagamento = Pick<PagamentoPedido, "forma" | "parcelas" | "valor" | "juros">;

export function tipoDoPagamento(p: Pick<Pagamento, "forma" | "parcelas">): TipoPagamento {
  if (p.forma !== "cartao") return p.forma;
  return p.parcelas > 1 ? "cartao_parcelado" : "cartao_vista";
}

/** "Pix", "Cartão à vista", "Cartão 3x". */
export function rotuloDoPagamento(p: Pick<Pagamento, "forma" | "parcelas">): string {
  const tipo = tipoDoPagamento(p);
  return tipo === "cartao_parcelado" ? `Cartão ${p.parcelas}x` : TIPO_PAGAMENTO_LABELS[tipo];
}

export function arredondar(valor: number): number {
  return Math.round(valor * 100) / 100;
}

/** Total que o cliente paga: o valor mais a taxa daquele número de parcelas. */
export function totalComTaxa(valor: number, percentual: number): number {
  return arredondar(valor * (1 + percentual / 100));
}

export function totalPago(pagamentos: Pick<Pagamento, "valor">[]): number {
  return arredondar(pagamentos.reduce((acc, p) => acc + Number(p.valor), 0));
}

/**
 * Quanto o cliente deve pagar no total.
 *
 * `valor_cobrado` é a soma dos pagamentos. Quando difere dela, foi gravado à mão
 * — pedido anterior ao registro de pagamentos ou venda da vitrine — e aí é ele o
 * valor combinado, não o da precificação.
 */
export function valorCombinado(
  valorCobrado: number | null,
  pagamentos: Pick<Pagamento, "valor">[],
  valorFinal: number | null
): number | null {
  if (valorCobrado != null && arredondar(valorCobrado) !== totalPago(pagamentos)) return valorCobrado;
  return valorFinal;
}

/** Resumo de uma linha: só a forma quando é uma, com os valores quando são várias. */
export function descreverPagamentos(pagamentos: Pagamento[]): string {
  if (pagamentos.length === 1) return rotuloDoPagamento(pagamentos[0]);
  return pagamentos.map((p) => `${rotuloDoPagamento(p)} ${formatCurrency(Number(p.valor))}`).join(" + ");
}

export interface ResumoPagamentos {
  formas: { tipo: TipoPagamento; total: number; pedidos: number }[];
  /** Parte da receita sem pagamento registrado. */
  naoInformado: { total: number; pedidos: number };
  /** Registrado além do valor cobrado — sinal de valor errado em algum pedido. */
  excedente: number;
  /** Juros de parcelamento pagos pelos clientes — fora das formas e da receita. */
  juros: number;
}

/**
 * Receita aberta por forma de pagamento.
 *
 * Formas + não informado − excedente = soma dos valores cobrados, que é a
 * receita da tela. A conta é por pedido: o que sobra em um não pode cobrir o
 * que falta em outro.
 */
export function resumirPagamentos(
  pedidos: { valorCobrado: number; pagamentos: Pagamento[] }[]
): ResumoPagamentos {
  const formas = TIPOS_PAGAMENTO.map((tipo) => ({ tipo, total: 0, pedidos: 0 }));
  const naoInformado = { total: 0, pedidos: 0 };
  let excedente = 0;
  let juros = 0;

  for (const pedido of pedidos) {
    for (const p of pedido.pagamentos) juros = arredondar(juros + Number(p.juros ?? 0));
    for (const forma of formas) {
      const doTipo = pedido.pagamentos.filter((p) => tipoDoPagamento(p) === forma.tipo);
      if (doTipo.length === 0) continue;
      forma.total = arredondar(forma.total + totalPago(doTipo));
      forma.pedidos += 1;
    }
    const falta = arredondar(pedido.valorCobrado - totalPago(pedido.pagamentos));
    if (falta > 0) {
      naoInformado.total = arredondar(naoInformado.total + falta);
      naoInformado.pedidos += 1;
    } else {
      excedente = arredondar(excedente - falta);
    }
  }

  return { formas, naoInformado, excedente, juros };
}
