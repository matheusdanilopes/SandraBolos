"use server";

import { revalidatePath } from "next/cache";
import { createServerSupabaseClient } from "@/lib/supabaseServer";
import { isErroDeConexao, mensagemErro } from "@/lib/erros";
import { calcularTotalItem } from "@/lib/precificacao";
import { exigirSessao } from "@/lib/sessao";
import type { MotivoNaoVendido, TipoPedido, UnidadeMedida } from "@/types/database";

const UNIDADES: UnidadeMedida[] = ["peso_kg", "cento", "unidade"];
const TIPOS: TipoPedido[] = ["bolo", "doce", "kit"];
const MOTIVOS: MotivoNaoVendido[] = ["descarte", "doacao", "consumo", "outro"];

function revalidarTelas(pedidoId?: string | null) {
  revalidatePath("/vitrine");
  revalidatePath("/vitrine/relatorio");
  revalidatePath("/pedidos");
  revalidatePath("/clientes");
  revalidatePath("/financeiro");
  revalidatePath("/");
  if (pedidoId) revalidatePath(`/pedidos/${pedidoId}`);
}

function hoje(): string {
  return new Date().toISOString().split("T")[0];
}

// ─── Cadastro ────────────────────────────────────────────────────────────────

export interface NovoItemVitrinePayload {
  produtoId: string;
  tipo: TipoPedido;
  quantidade: number;
  precoUnitario: number;
  dataProducao?: string;
}

/** Cadastra um bolo feito para pronta entrega. Um registro por bolo. */
export async function cadastrarItemVitrineAction(
  data: NovoItemVitrinePayload
): Promise<{ error?: string }> {
  await exigirSessao();
  if (!TIPOS.includes(data.tipo)) return { error: "Tipo inválido" };
  if (!(data.quantidade > 0)) return { error: "Informe o peso ou a quantidade" };
  if (!(data.precoUnitario >= 0)) return { error: "Preço inválido" };

  const supabase = createServerSupabaseClient();

  // O nome e a unidade vêm do catálogo, não da tela: são eles que ficam
  // gravados como cópia, e o relatório agrupa por esse nome.
  const { data: produto, error: erroProduto } = await supabase
    .from("produtos")
    .select("id, nome, unidade_medida")
    .eq("id", data.produtoId)
    .single();
  if (isErroDeConexao(erroProduto)) return { error: mensagemErro(erroProduto) };
  if (erroProduto || !produto) return { error: "Produto não encontrado" };

  const unidade = produto.unidade_medida as UnidadeMedida;
  if (!UNIDADES.includes(unidade)) return { error: "Unidade do produto inválida" };

  const quantidade = unidade === "peso_kg" ? data.quantidade : Math.round(data.quantidade);

  const { error } = await supabase.from("vitrine").insert({
    produto_id: produto.id,
    nome_produto: produto.nome,
    unidade_medida: unidade,
    tipo: data.tipo,
    quantidade,
    preco_unitario: data.precoUnitario,
    valor: calcularTotalItem(quantidade, data.precoUnitario, unidade),
    data_producao: data.dataProducao || hoje(),
  });

  if (error) return { error: mensagemErro(error) };
  revalidarTelas();
  return {};
}

/** Apaga um bolo cadastrado por engano. Só enquanto está disponível. */
export async function excluirItemVitrineAction(itemId: string): Promise<{ error?: string }> {
  await exigirSessao();
  const supabase = createServerSupabaseClient();

  const { data, error } = await supabase
    .from("vitrine")
    .delete()
    .eq("id", itemId)
    .eq("status", "disponivel")
    .select("id");

  if (error) return { error: mensagemErro(error) };
  if (!data?.length) return { error: "Só dá para excluir um bolo que ainda está disponível." };
  revalidarTelas();
  return {};
}

// ─── Venda ───────────────────────────────────────────────────────────────────

export interface VendaVitrinePayload {
  clienteId?: string;
  novoClienteNome?: string;
  novoClienteTelefone?: string;
  /** Valor combinado com o cliente — sugerido pelo valor do bolo. */
  valorVenda: number;
  dataEntrega: string;
  horaEntrega?: string | null;
  horaRetirada?: string | null;
  descricao?: string;
}

/**
 * Vende um bolo da vitrine para um cliente.
 *
 * O bolo já está pronto, então o pedido nasce como "feito" — pula a produção,
 * mas segue o fluxo de entrega como qualquer encomenda: aparece no "a receber"
 * e só vira receita quando for marcado como entregue.
 */
export async function venderItemVitrineAction(
  itemId: string,
  data: VendaVitrinePayload
): Promise<{ error?: string; pedidoId?: string }> {
  await exigirSessao();
  if (!data.dataEntrega) return { error: "Informe a data de entrega" };
  if (!(data.valorVenda >= 0)) return { error: "Valor da venda inválido" };
  if (!data.clienteId && (!data.novoClienteNome?.trim() || !data.novoClienteTelefone?.trim()))
    return { error: "Informe o cliente" };

  const supabase = createServerSupabaseClient();

  // Reserva o bolo antes de tudo: o filtro por "disponivel" faz o segundo
  // toque (ou outro celular vendendo o mesmo bolo) não encontrar nada.
  // `data_baixa` é o dia em que a venda foi feita; a data de entrega fica no
  // pedido — uma venda para entregar daqui a uma semana é venda de hoje.
  const { data: reservados, error: erroReserva } = await supabase
    .from("vitrine")
    .update({ status: "vendido", data_baixa: hoje() })
    .eq("id", itemId)
    .eq("status", "disponivel")
    .select("*");
  if (erroReserva) return { error: mensagemErro(erroReserva) };
  const item = reservados?.[0];
  if (!item) return { error: "Este bolo não está mais disponível." };

  async function liberar(erro: string) {
    await supabase
      .from("vitrine")
      .update({ status: "disponivel", data_baixa: null, pedido_id: null })
      .eq("id", itemId);
    return { error: erro };
  }

  let clienteId = data.clienteId || null;
  if (!clienteId) {
    const { data: cliente, error: erroCliente } = await supabase
      .from("clientes")
      .insert({ nome: data.novoClienteNome!.trim(), telefone: data.novoClienteTelefone!.trim() })
      .select("id")
      .single();
    if (erroCliente || !cliente) return liberar(mensagemErro(erroCliente));
    clienteId = cliente.id;
  }

  const unidade = item.unidade_medida as UnidadeMedida;
  const valorVenda = Math.round(data.valorVenda * 100) / 100;
  const valorBolo = Number(item.valor);

  const { data: pedido, error: erroPedido } = await supabase
    .from("pedidos")
    .insert({
      cliente_id: clienteId,
      pronta_entrega: true,
      status: "feito",
      tipo: item.tipo,
      data_entrega: data.dataEntrega,
      hora_entrega: data.horaEntrega || null,
      hora_retirada: data.horaRetirada || null,
      descricao: data.descricao?.trim() || null,
      topper: "nao",
      peso: unidade === "peso_kg" ? Number(item.quantidade) : null,
      quantidade: unidade === "peso_kg" ? null : Number(item.quantidade),
      // O bolo já foi pesado: a precificação está feita na hora da venda.
      // O valor combinado fica como preço corrigido quando difere do bolo.
      valor_calculado: valorBolo,
      preco_corrigido: valorVenda !== valorBolo ? valorVenda : null,
      // Mesmo que a precificação grava no "feito" de uma encomenda. Só conta
      // como receita depois que o pedido for marcado como entregue.
      valor_cobrado: valorVenda,
    })
    .select("id")
    .single();
  if (erroPedido || !pedido) return liberar(mensagemErro(erroPedido));

  const { error: erroItem } = await supabase.from("itens_pedido").insert({
    pedido_id: pedido.id,
    produto_id: item.produto_id,
    nome_produto: item.nome_produto,
    unidade_medida: unidade,
    preco_unitario: Number(item.preco_unitario),
    quantidade: Number(item.quantidade),
    valor_total: valorBolo,
    quantidade_real: Number(item.quantidade),
    preco_real: Number(item.preco_unitario),
    valor_real: valorBolo,
  });
  if (erroItem) {
    await supabase.from("pedidos").delete().eq("id", pedido.id);
    return liberar(mensagemErro(erroItem));
  }

  const { error: erroVinculo } = await supabase
    .from("vitrine")
    .update({ pedido_id: pedido.id })
    .eq("id", itemId);
  if (erroVinculo) {
    await supabase.from("itens_pedido").delete().eq("pedido_id", pedido.id);
    await supabase.from("pedidos").delete().eq("id", pedido.id);
    return liberar(mensagemErro(erroVinculo));
  }

  revalidarTelas(pedido.id);
  return { pedidoId: pedido.id };
}

/**
 * Desfaz uma venda registrada por engano (cliente errado, bolo errado).
 *
 * Só antes da entrega: depois dela a venda já é receita e o caminho é corrigir
 * no próprio pedido. O pedido da venda é apagado e o bolo volta à vitrine.
 */
export async function desfazerVendaVitrineAction(itemId: string): Promise<{ error?: string }> {
  await exigirSessao();
  const supabase = createServerSupabaseClient();

  const { data: item, error } = await supabase
    .from("vitrine")
    .select("id, status, pedido_id, pedidos(status)")
    .eq("id", itemId)
    .single();
  if (isErroDeConexao(error)) return { error: mensagemErro(error) };
  if (error || !item) return { error: "Bolo não encontrado" };
  if (item.status !== "vendido") return { error: "Este bolo não está vendido." };

  const pedidoRel = item.pedidos as unknown as { status: string } | { status: string }[] | null;
  const statusPedido = Array.isArray(pedidoRel) ? pedidoRel[0]?.status : pedidoRel?.status;
  if (statusPedido === "entregue")
    return { error: "A venda já foi entregue. Corrija pelo pedido." };

  if (item.pedido_id) {
    const { error: erroItens } = await supabase.from("itens_pedido").delete().eq("pedido_id", item.pedido_id);
    if (erroItens) return { error: mensagemErro(erroItens) };
    await supabase.from("imagens_pedido").delete().eq("pedido_id", item.pedido_id);
    const { error: erroPedido } = await supabase.from("pedidos").delete().eq("id", item.pedido_id);
    if (erroPedido) return { error: mensagemErro(erroPedido) };
  }

  const { error: erroVolta } = await supabase
    .from("vitrine")
    .update({ status: "disponivel", pedido_id: null, data_baixa: null })
    .eq("id", itemId);
  if (erroVolta) return { error: mensagemErro(erroVolta) };

  revalidarTelas(item.pedido_id);
  return {};
}

// ─── Não vendido ─────────────────────────────────────────────────────────────

export async function marcarNaoVendidoAction(
  itemId: string,
  motivo: MotivoNaoVendido,
  observacao?: string,
  dataBaixa?: string
): Promise<{ error?: string }> {
  await exigirSessao();
  if (!MOTIVOS.includes(motivo)) return { error: "Escolha o motivo" };
  if (motivo === "outro" && !observacao?.trim()) return { error: "Descreva o motivo" };

  const supabase = createServerSupabaseClient();
  const { data, error } = await supabase
    .from("vitrine")
    .update({
      status: "nao_vendido",
      motivo,
      observacao: observacao?.trim() || null,
      data_baixa: dataBaixa || hoje(),
    })
    .eq("id", itemId)
    .eq("status", "disponivel")
    .select("id");

  if (error) return { error: mensagemErro(error) };
  if (!data?.length) return { error: "Este bolo não está mais disponível." };
  revalidarTelas();
  return {};
}

/** Volta um bolo marcado como não vendido para a vitrine. */
export async function desfazerNaoVendidoAction(itemId: string): Promise<{ error?: string }> {
  await exigirSessao();
  const supabase = createServerSupabaseClient();
  const { data, error } = await supabase
    .from("vitrine")
    .update({ status: "disponivel", motivo: null, observacao: null, data_baixa: null })
    .eq("id", itemId)
    .eq("status", "nao_vendido")
    .select("id");

  if (error) return { error: mensagemErro(error) };
  if (!data?.length) return { error: "Este bolo não está marcado como não vendido." };
  revalidarTelas();
  return {};
}
