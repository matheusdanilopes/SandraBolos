"use server";

import { revalidatePath } from "next/cache";
import { createServerSupabaseClient } from "@/lib/supabaseServer";
import { isErroDeConexao, mensagemErro } from "@/lib/erros";
import { exigirSessao } from "@/lib/sessao";
import { arredondar } from "@/lib/pagamentos";
import { lerValoresDoPedido, type ValoresDoPedido } from "@/lib/valorCobrado";

const CANCELAVEIS = ["novo", "produzindo", "feito"];

export async function cancelarPedidoAction(
  pedidoId: string,
  motivo?: string
): Promise<{ error?: string }> {
  await exigirSessao();
  const supabase = createServerSupabaseClient();

  const { data: pedido, error: fetchError } = await supabase
    .from("pedidos")
    .select("status, descricao")
    .eq("id", pedidoId)
    .single();

  // Rede fora do ar não é pedido inexistente — dizer "não encontrado" aqui
  // faria parecer que o pedido sumiu do banco.
  if (isErroDeConexao(fetchError)) return { error: mensagemErro(fetchError) };
  if (fetchError || !pedido) return { error: "Pedido não encontrado" };
  if (!CANCELAVEIS.includes(pedido.status)) return { error: "Este pedido não pode ser cancelado" };

  const dataAtual = new Date().toLocaleDateString("pt-BR");
  const nota = motivo?.trim()
    ? `[Cancelado em ${dataAtual} — Motivo: ${motivo.trim()}]`
    : `[Cancelado em ${dataAtual}]`;

  const novaDescricao = pedido.descricao
    ? `${nota}\n\n${pedido.descricao}`
    : nota;

  const { error } = await supabase
    .from("pedidos")
    .update({ status: "cancelado", descricao: novaDescricao })
    .eq("id", pedidoId);

  if (error) return { error: mensagemErro(error) };

  // Venda de pronta entrega cancelada: o bolo não saiu, volta para a vitrine.
  await supabase
    .from("vitrine")
    .update({ status: "disponivel", pedido_id: null, data_baixa: null })
    .eq("pedido_id", pedidoId);
  revalidatePath("/vitrine");
  revalidatePath("/vitrine/relatorio");

  revalidatePath(`/pedidos/${pedidoId}`);
  revalidatePath("/pedidos");
  // O pedido cancelado sai da tela de Toppers; sem esta linha ele continuaria
  // lá, contado nos totais, até a próxima revalidação daquela rota.
  revalidatePath("/toppers");
  // E sai das contas do financeiro — receita, a receber e o topper a pagar.
  revalidatePath("/financeiro");
  revalidatePath("/");
  return {};
}

export async function avancarStatusAction(
  pedidoId: string,
  proximoStatus: string
): Promise<{ error?: string }> {
  await exigirSessao();
  const supabase = createServerSupabaseClient();
  const { error } = await supabase
    .from("pedidos")
    .update({ status: proximoStatus })
    .eq("id", pedidoId);

  if (error) return { error: mensagemErro(error) };

  revalidatePath(`/pedidos/${pedidoId}`);
  revalidatePath("/pedidos");
  // "Feito" é o que está a receber e "entregue" é a receita: andar no fluxo
  // move dinheiro de uma coluna do financeiro para a outra.
  revalidatePath("/financeiro");
  revalidatePath("/");
  return {};
}

export async function voltarStatusAction(
  pedidoId: string,
  statusAnterior: string
): Promise<{ error?: string }> {
  await exigirSessao();
  const supabase = createServerSupabaseClient();
  const { error } = await supabase
    .from("pedidos")
    .update({ status: statusAnterior })
    .eq("id", pedidoId);

  if (error) return { error: mensagemErro(error) };

  revalidatePath(`/pedidos/${pedidoId}`);
  revalidatePath("/pedidos");
  revalidatePath("/financeiro");
  revalidatePath("/");
  return {};
}

export async function salvarPrecificacaoAction(
  pedidoId: string,
  precoPorKg: number | null,
  valorCalculado: number | null,
  precoCorrigido: number | null,
  valorManual: number | null
): Promise<{ error?: string }> {
  await exigirSessao();
  const supabase = createServerSupabaseClient();
  const { valores, error: erroValores } = await lerValoresDoPedido(supabase, pedidoId);
  if (!valores) return { error: erroValores };

  const { error } = await supabase
    .from("pedidos")
    .update({
      preco_por_kg: precoPorKg,
      valor_calculado: valorCalculado,
      ...camposDaPrecificacao(valores, precoCorrigido, valorManual),
    })
    .eq("id", pedidoId);

  if (error) return { error: mensagemErro(error) };

  revalidatePath(`/pedidos/${pedidoId}`);
  // O valor do pedido entra no previsto e no "a receber" do financeiro.
  revalidatePath("/financeiro");
  revalidatePath("/");
  return {};
}

/**
 * O que a precificação grava no pedido.
 *
 * O valor manual é o total que o cliente paga, topper incluso; `preco_corrigido`
 * guarda só a produção, e o topper volta a ser somado por `calcularValorFinal` —
 * assim o manual vale em todas as telas. `valor_cobrado` é a soma dos pagamentos
 * e só é tocado aqui quando foi gravado à mão, para não ficar com o valor velho.
 */
function camposDaPrecificacao(
  valores: ValoresDoPedido,
  precoAjustado: number | null,
  valorManual: number | null
) {
  const producao = valorManual != null ? arredondar(valorManual - valores.topper) : precoAjustado;
  return {
    preco_corrigido: producao,
    ...(valores.cobradoAvulso && producao != null
      ? { valor_cobrado: arredondar(producao + valores.topper) }
      : {}),
  };
}

/**
 * As colunas da apuração chegam pela migração 013. Sem ela o banco recusa a
 * gravação com um "could not find the column" que não diz o que fazer a quem
 * está com o pedido na mão.
 */
const MSG_MIGRACAO_ITENS =
  "O banco ainda não tem os campos de apuração por item. Rode a migração 013 no SQL Editor do Supabase.";

function ehColunaAusente(erro: unknown): boolean {
  const e = erro as { code?: unknown; message?: unknown } | null;
  const texto = `${e?.code ?? ""} ${e?.message ?? ""}`;
  return /PGRST204|could not find the .* column|column .* does not exist/i.test(texto);
}

export interface ItemPrecificacaoPayload {
  id: string;
  quantidadeReal: number;
  precoReal: number;
  valorReal: number;
}

/**
 * Precificação de um pedido com itens — um bolo por item, cada um com o seu
 * peso real.
 *
 * A apuração vai para `itens_pedido` (o que saiu de cada item) e a soma para o
 * pedido, que é de onde o financeiro lê. Os itens são gravados primeiro: se um
 * deles falhar, o total do pedido não é atualizado, para a tela não mostrar uma
 * soma que não corresponde ao que está gravado nos itens.
 */
export async function salvarPrecificacaoItensAction(
  pedidoId: string,
  itens: ItemPrecificacaoPayload[],
  valorCalculado: number | null,
  precoCorrigido: number | null,
  valorManual: number | null
): Promise<{ error?: string }> {
  await exigirSessao();
  const supabase = createServerSupabaseClient();

  const { valores, error: erroValores } = await lerValoresDoPedido(supabase, pedidoId);
  if (!valores) return { error: erroValores };

  const resultados = await Promise.all(
    itens.map((item) =>
      supabase
        .from("itens_pedido")
        .update({
          quantidade_real: item.quantidadeReal,
          preco_real: item.precoReal,
          valor_real: item.valorReal,
        })
        .eq("id", item.id)
        .eq("pedido_id", pedidoId)
    )
  );

  const falha = resultados.find((r) => r.error);
  if (falha?.error) {
    return {
      error: ehColunaAusente(falha.error) ? MSG_MIGRACAO_ITENS : mensagemErro(falha.error),
    };
  }

  const { error } = await supabase
    .from("pedidos")
    .update({
      // O preço por kg do pedido perde o sentido com vários itens: cada um tem
      // o seu, gravado na própria linha.
      preco_por_kg: itens.length === 1 ? itens[0].precoReal : null,
      valor_calculado: valorCalculado,
      ...camposDaPrecificacao(valores, precoCorrigido, valorManual),
    })
    .eq("id", pedidoId);

  if (error) return { error: mensagemErro(error) };

  revalidatePath(`/pedidos/${pedidoId}`);
  revalidatePath("/pedidos");
  revalidatePath("/financeiro");
  revalidatePath("/");
  return {};
}
