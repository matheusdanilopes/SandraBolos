"use server";

import { revalidatePath } from "next/cache";
import { createServerSupabaseClient } from "@/lib/supabaseServer";
import { isErroDeConexao, mensagemErro } from "@/lib/erros";
import { exigirSessao } from "@/lib/sessao";
import { MAX_PARCELAS, arredondar } from "@/lib/pagamentos";
import type { FormaPagamento } from "@/types/database";

const FORMAS: FormaPagamento[] = ["pix", "dinheiro", "cartao"];

function revalidarTelas(pedidoId: string) {
  revalidatePath(`/pedidos/${pedidoId}`);
  revalidatePath("/financeiro");
}

export async function adicionarPagamentoAction(
  pedidoId: string,
  data: { forma: FormaPagamento; parcelas: number; valor: number; juros: number; data: string }
): Promise<{ error?: string }> {
  await exigirSessao();

  const valor = arredondar(data.valor);
  const parcelas = data.forma === "cartao" ? data.parcelas : 1;
  if (!FORMAS.includes(data.forma)) return { error: "Escolha a forma de pagamento" };
  if (!Number.isFinite(valor) || valor <= 0) return { error: "Informe um valor maior que zero" };
  if (!Number.isInteger(parcelas) || parcelas < 1 || parcelas > MAX_PARCELAS)
    return { error: "Número de parcelas inválido" };
  const juros = parcelas > 1 ? arredondar(data.juros) : 0;
  if (!Number.isFinite(juros) || juros < 0)
    return { error: "O total com juros não pode ser menor que o valor" };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data.data)) return { error: "Informe a data do pagamento" };

  const supabase = createServerSupabaseClient();
  const { data: pedido, error: erroPedido } = await supabase
    .from("pedidos")
    .select("status")
    .eq("id", pedidoId)
    .single();
  if (isErroDeConexao(erroPedido)) return { error: mensagemErro(erroPedido) };
  if (erroPedido || !pedido) return { error: "Pedido não encontrado" };
  if (pedido.status === "cancelado") return { error: "Pedido cancelado não recebe pagamento" };

  const { error } = await supabase
    .from("pagamentos_pedido")
    .insert({
      pedido_id: pedidoId,
      forma: data.forma,
      parcelas,
      valor,
      data: data.data,
      // Só vai quando há juros: sem a migration 021 os demais pagamentos seguem.
      ...(juros > 0 ? { juros } : {}),
    });
  if (error?.code === "PGRST204")
    return {
      error:
        "O banco ainda não tem o campo de juros. Rode a migração 021 no SQL Editor do Supabase.",
    };
  if (error) return { error: mensagemErro(error) };

  revalidarTelas(pedidoId);
  return {};
}

export async function removerPagamentoAction(
  pagamentoId: string,
  pedidoId: string
): Promise<{ error?: string }> {
  await exigirSessao();
  const supabase = createServerSupabaseClient();
  const { error } = await supabase
    .from("pagamentos_pedido")
    .delete()
    .eq("id", pagamentoId)
    .eq("pedido_id", pedidoId);
  if (error) return { error: mensagemErro(error) };

  revalidarTelas(pedidoId);
  return {};
}
