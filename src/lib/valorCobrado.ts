import type { createServerSupabaseClient } from "@/lib/supabaseServer";
import { arredondar, totalPago, valorCombinado } from "@/lib/pagamentos";
import { calcularValorFinal, valorTopperDoPedido } from "@/lib/utils";
import { mensagemErro } from "@/lib/erros";
import type { PedidoComCliente } from "@/types/database";

type SupabaseServerClient = ReturnType<typeof createServerSupabaseClient>;

export interface ValoresDoPedido {
  status: string;
  /** Topper encomendado ou de brinde — somado à produção no valor do pedido. */
  topper: number;
  /** Quanto o cliente deve pagar no total. */
  combinado: number | null;
  /** `valor_cobrado` gravado à mão (pedido antigo, vitrine), e não pela soma dos pagamentos. */
  cobradoAvulso: boolean;
}

/** Erro do PostgREST para tabela que ainda não existe (migration 020). */
function tabelaAusente(erro: { code?: string } | null): boolean {
  return erro?.code === "PGRST205";
}

export async function lerValoresDoPedido(
  supabase: SupabaseServerClient,
  pedidoId: string
): Promise<{ valores?: ValoresDoPedido; error?: string }> {
  const [pedidoResult, pagamentosResult] = await Promise.all([
    supabase
      .from("pedidos")
      .select("status, valor_cobrado, valor_calculado, preco_corrigido, valor_brinde, topper, toppers_pedido(valor), itens_pedido(valor_total)")
      .eq("id", pedidoId)
      .single(),
    supabase.from("pagamentos_pedido").select("valor").eq("pedido_id", pedidoId),
  ]);
  if (pedidoResult.error) return { error: mensagemErro(pedidoResult.error) };
  if (pagamentosResult.error && !tabelaAusente(pagamentosResult.error))
    return { error: mensagemErro(pagamentosResult.error) };

  const pedido = pedidoResult.data as unknown as PedidoComCliente;
  const pagamentos = pagamentosResult.data ?? [];
  return {
    valores: {
      status: pedido.status,
      topper: (valorTopperDoPedido(pedido) ?? 0) + (pedido.valor_brinde ?? 0),
      combinado: valorCombinado(pedido.valor_cobrado, pagamentos, calcularValorFinal(pedido)),
      cobradoAvulso:
        pedido.valor_cobrado != null && arredondar(pedido.valor_cobrado) !== totalPago(pagamentos),
    },
  };
}

/**
 * Grava em `valor_cobrado` — a receita do financeiro — a soma dos pagamentos.
 *
 * `antes` são os valores lidos antes de mexer nos pagamentos: se o cobrado era
 * avulso, ele era também o valor combinado, que se perderia ao ser substituído
 * pela soma. Ele passa para `preco_corrigido`, que é onde mora esse valor.
 */
export async function sincronizarValorCobrado(
  supabase: SupabaseServerClient,
  pedidoId: string,
  antes: ValoresDoPedido
): Promise<{ error?: string }> {
  const { data: pagamentos, error } = await supabase
    .from("pagamentos_pedido")
    .select("valor")
    .eq("pedido_id", pedidoId);
  if (error) return { error: mensagemErro(error) };

  const { error: erroPedido } = await supabase
    .from("pedidos")
    .update({
      valor_cobrado: pagamentos.length > 0 ? totalPago(pagamentos) : null,
      ...(antes.cobradoAvulso && antes.combinado != null
        ? { preco_corrigido: arredondar(antes.combinado - antes.topper) }
        : {}),
    })
    .eq("id", pedidoId);
  return erroPedido ? { error: mensagemErro(erroPedido) } : {};
}
