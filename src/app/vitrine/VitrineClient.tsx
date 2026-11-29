"use client";

import { useCallback, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { differenceInCalendarDays, format, parseISO } from "date-fns";
import { Plus, Trash2, ShoppingCart, Ban, Undo2, ExternalLink, Package, CheckCircle2 } from "lucide-react";
import { SeletorCliente } from "@/app/pedidos/SeletorCliente";
import { SeletorProduto } from "@/app/pedidos/SeletorProduto";
import { listarClientesAction, type ClienteOpcao } from "@/app/clientes/actions";
import { StatusBadge } from "@/components/StatusBadge";
import { ConfirmacaoInline } from "@/components/ConfirmacaoInline";
import { calcularTotalItem, formatQuantidade, labelPreco } from "@/lib/precificacao";
import { cn, formatCurrency, formatDate } from "@/lib/utils";
import { mensagemErro } from "@/lib/erros";
import {
  MOTIVO_LABELS,
  TIPO_LABELS,
  type CategoriaProduto,
  type ItemVitrineComPedido,
  type MotivoNaoVendido,
  type ProdutoComCategoria,
  type TipoPedido,
} from "@/types/database";
import {
  cadastrarItemVitrineAction,
  desfazerNaoVendidoAction,
  desfazerVendaVitrineAction,
  excluirItemVitrineAction,
  marcarNaoVendidoAction,
  venderItemVitrineAction,
} from "./actions";

interface Props {
  disponiveis: ItemVitrineComPedido[];
  recentes: ItemVitrineComPedido[];
  diasRecentes: number;
  clientes: ClienteOpcao[];
  produtos: ProdutoComCategoria[];
  categorias: CategoriaProduto[];
}

function hoje(): string {
  return format(new Date(), "yyyy-MM-dd");
}

function num(texto: string): number | null {
  if (texto.trim() === "") return null;
  const v = parseFloat(texto.replace(",", "."));
  return Number.isNaN(v) ? null : v;
}

function chip(ativo: boolean) {
  return cn(
    "flex-1 py-1.5 text-xs rounded-lg border font-medium transition-colors",
    ativo ? "bg-brand-600 text-white border-brand-600" : "bg-white text-gray-600 border-gray-300"
  );
}

function diasNaVitrine(dataProducao: string): string {
  const dias = differenceInCalendarDays(new Date(), parseISO(dataProducao));
  if (dias <= 0) return "feito hoje";
  if (dias === 1) return "feito ontem";
  return `há ${dias} dias na vitrine`;
}

export function VitrineClient({ disponiveis, recentes, diasRecentes, clientes, produtos, categorias }: Props) {
  // A lista de clientes é relida ao abrir uma venda — o mesmo cuidado do
  // formulário de pedido com o cache do roteador.
  const [listaClientes, setListaClientes] = useState(clientes);
  const [carregandoClientes, setCarregandoClientes] = useState(false);
  const [erroClientes, setErroClientes] = useState("");
  const [vendaFeita, setVendaFeita] = useState<{ pedidoId: string; nome: string } | null>(null);

  const recarregarClientes = useCallback(async () => {
    setCarregandoClientes(true);
    const result = await listarClientesAction();
    setCarregandoClientes(false);
    if (result.error || !result.clientes) {
      setErroClientes(result.error ?? "Não foi possível atualizar a lista de clientes");
      return;
    }
    setErroClientes("");
    setListaClientes(result.clientes);
  }, []);

  const vendidos = recentes.filter((i) => i.status === "vendido");
  const naoVendidos = recentes.filter((i) => i.status === "nao_vendido");

  return (
    <div className="space-y-4">
      {vendaFeita && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3">
          <CheckCircle2 size={16} className="text-emerald-600 flex-shrink-0" />
          <p className="text-sm text-emerald-800 flex-1">
            Venda registrada: <span className="font-medium">{vendaFeita.nome}</span>. O pedido está como Feito,
            aguardando a entrega.
          </p>
          <Link href={`/pedidos/${vendaFeita.pedidoId}`} className="text-xs font-medium text-emerald-700 underline whitespace-nowrap">
            Abrir pedido
          </Link>
        </div>
      )}

      <NovoItemForm produtos={produtos} categorias={categorias} />

      <section className="space-y-2">
        <h2 className="font-semibold text-sm text-gray-700">Disponíveis ({disponiveis.length})</h2>
        {disponiveis.length === 0 ? (
          <div className="card p-6 flex flex-col items-center gap-1.5 text-gray-400">
            <Package size={24} strokeWidth={1.5} />
            <p className="text-sm">Nenhum bolo na vitrine</p>
          </div>
        ) : (
          disponiveis.map((item) => (
            <ItemDisponivel
              key={item.id}
              item={item}
              clientes={listaClientes}
              carregandoClientes={carregandoClientes}
              erroClientes={erroClientes}
              onAbrirVenda={() => void recarregarClientes()}
              onRecarregarClientes={() => void recarregarClientes()}
              onVendido={(pedidoId) => setVendaFeita({ pedidoId, nome: item.nome_produto })}
            />
          ))
        )}
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold text-sm text-gray-700">
          Vendidos nos últimos {diasRecentes} dias ({vendidos.length})
        </h2>
        {vendidos.length === 0 ? (
          <p className="text-xs text-gray-400">Nenhuma venda no período.</p>
        ) : (
          vendidos.map((item) => <ItemBaixado key={item.id} item={item} />)
        )}
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold text-sm text-gray-700">
          Não vendidos nos últimos {diasRecentes} dias ({naoVendidos.length})
        </h2>
        {naoVendidos.length === 0 ? (
          <p className="text-xs text-gray-400">Nenhum bolo sobrou no período.</p>
        ) : (
          naoVendidos.map((item) => <ItemBaixado key={item.id} item={item} />)
        )}
      </section>
    </div>
  );
}

// ─── Cadastro ────────────────────────────────────────────────────────────────

function NovoItemForm({ produtos, categorias }: { produtos: ProdutoComCategoria[]; categorias: CategoriaProduto[] }) {
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const [produto, setProduto] = useState<ProdutoComCategoria | null>(null);
  const [tipo, setTipo] = useState<TipoPedido>("bolo");
  const [quantidade, setQuantidade] = useState("");
  const [preco, setPreco] = useState("");
  const [dataProducao, setDataProducao] = useState(hoje());
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [, startTransition] = useTransition();

  const unidade = produto?.unidade_medida ?? null;
  const qtd = num(quantidade);
  const precoNum = num(preco);
  const total = unidade && qtd && qtd > 0 && precoNum !== null ? calcularTotalItem(qtd, precoNum, unidade) : null;

  function selecionar(p: ProdutoComCategoria | null) {
    setProduto(p);
    setPreco(p ? p.preco_padrao.toString() : "");
    setQuantidade("");
    setErro("");
  }

  async function salvar() {
    if (!produto) return setErro("Selecione o produto");
    if (!qtd || qtd <= 0) return setErro(unidade === "peso_kg" ? "Informe o peso" : "Informe a quantidade");
    if (precoNum === null || precoNum < 0) return setErro("Preço inválido");
    setErro("");
    setSalvando(true);
    try {
      const result = await cadastrarItemVitrineAction({
        produtoId: produto.id,
        tipo,
        quantidade: qtd,
        precoUnitario: precoNum,
        dataProducao,
      });
      if (result.error) return setErro(result.error);
      // Mantém o produto escolhido: é comum colocar vários bolos iguais.
      setQuantidade("");
      startTransition(() => router.refresh());
    } catch (e) {
      setErro(mensagemErro(e));
    } finally {
      setSalvando(false);
    }
  }

  if (!aberto) {
    return (
      <button type="button" onClick={() => setAberto(true)} className="btn-primary w-full flex items-center justify-center gap-1.5">
        <Plus size={16} /> Colocar bolo na vitrine
      </button>
    );
  }

  return (
    <div className="card p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold text-sm text-gray-700">Novo bolo na vitrine</h2>
        <button type="button" onClick={() => setAberto(false)} className="text-xs text-gray-500">Fechar</button>
      </div>

      {produtos.length === 0 ? (
        <p className="text-sm text-gray-500">
          Cadastre os produtos em <Link href="/produtos" className="text-brand-600 underline">Produtos</Link> primeiro.
        </p>
      ) : (
        <SeletorProduto produtos={produtos} categorias={categorias} produtoSelecionado={produto} onSelecionar={selecionar} />
      )}

      {produto && unidade && (
        <>
          <div>
            <label className="label">Tipo</label>
            <div className="flex gap-2">
              {(Object.keys(TIPO_LABELS) as TipoPedido[]).map((t) => (
                <button key={t} type="button" onClick={() => setTipo(t)} className={chip(tipo === t)}>
                  {TIPO_LABELS[t]}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              {/* Mesma convenção do pedido: o cento é lançado em unidades avulsas
                  (50 = meio cento), que é o que o cálculo do valor espera. */}
              <label className="label">
                {unidade === "peso_kg" ? "Peso (kg)" : unidade === "cento" ? "Qtd. avulsas" : "Quantidade"}
              </label>
              <input
                className="input"
                type="number"
                step={unidade === "peso_kg" ? "0.001" : "1"}
                min={unidade === "peso_kg" ? "0.001" : "1"}
                value={quantidade}
                onChange={(e) => { setQuantidade(e.target.value); setErro(""); }}
                placeholder={unidade === "peso_kg" ? "Ex: 1,500" : unidade === "cento" ? "Ex: 50" : "Ex: 1"}
              />
              {unidade === "cento" && qtd && qtd > 0 && (
                <p className="text-[10px] text-gray-500 mt-1">
                  {Math.round(qtd)} un. = {(qtd / 100).toFixed(2)} cento(s)
                </p>
              )}
            </div>
            <div>
              <label className="label">{labelPreco(unidade)}</label>
              <input className="input" type="number" step="0.01" min="0" value={preco}
                onChange={(e) => { setPreco(e.target.value); setErro(""); }} />
            </div>
          </div>
          <div>
            <label className="label">Feito em</label>
            <input className="input" type="date" value={dataProducao} onChange={(e) => setDataProducao(e.target.value)} />
          </div>
          {total !== null && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2">
              <p className="text-xs text-emerald-700 font-medium">Valor do bolo</p>
              <p className="text-lg font-bold text-emerald-800">{formatCurrency(total)}</p>
            </div>
          )}
        </>
      )}

      {erro && <p className="text-sm text-red-600">{erro}</p>}

      {produto && (
        <button type="button" onClick={() => void salvar()} disabled={salvando} className="btn-primary w-full">
          {salvando ? "Salvando..." : "Adicionar à vitrine"}
        </button>
      )}
    </div>
  );
}

// ─── Bolo disponível: vender ou dar baixa ────────────────────────────────────

interface ItemDisponivelProps {
  item: ItemVitrineComPedido;
  clientes: ClienteOpcao[];
  carregandoClientes: boolean;
  erroClientes: string;
  onAbrirVenda: () => void;
  onRecarregarClientes: () => void;
  onVendido: (pedidoId: string) => void;
}

function ItemDisponivel({
  item,
  clientes,
  carregandoClientes,
  erroClientes,
  onAbrirVenda,
  onRecarregarClientes,
  onVendido,
}: ItemDisponivelProps) {
  const router = useRouter();
  const [painel, setPainel] = useState<"venda" | "baixa" | "excluir" | null>(null);
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [, startTransition] = useTransition();

  // Venda
  const [novoCliente, setNovoCliente] = useState(clientes.length === 0);
  const [clienteId, setClienteId] = useState("");
  const [nomeCliente, setNomeCliente] = useState("");
  const [telefoneCliente, setTelefoneCliente] = useState("");
  const [valorVenda, setValorVenda] = useState(String(Number(item.valor)));
  const [dataEntrega, setDataEntrega] = useState(hoje());
  const [horaEntrega, setHoraEntrega] = useState("");
  const [horaRetirada, setHoraRetirada] = useState("");
  const [descricao, setDescricao] = useState("");

  // Não vendido
  const [motivo, setMotivo] = useState<MotivoNaoVendido | null>(null);
  const [observacao, setObservacao] = useState("");
  const [dataBaixa, setDataBaixa] = useState(hoje());

  function abrir(qual: "venda" | "baixa" | "excluir") {
    setErro("");
    setPainel((atual) => (atual === qual ? null : qual));
    if (qual === "venda") onAbrirVenda();
  }

  function irParaCadastroDeCliente(termo: string) {
    const digitos = termo.replace(/\D/g, "");
    const ehTelefone = digitos.length >= 4 && digitos.length >= termo.replace(/[\s()\-+]/g, "").length;
    if (ehTelefone) setTelefoneCliente(termo);
    else if (termo) setNomeCliente(termo);
    setClienteId("");
    setNovoCliente(true);
  }

  async function executar(acao: () => Promise<{ error?: string; pedidoId?: string }>) {
    setErro("");
    setSalvando(true);
    try {
      const result = await acao();
      if (result.error) return setErro(result.error);
      if (result.pedidoId) onVendido(result.pedidoId);
      setPainel(null);
      startTransition(() => router.refresh());
    } catch (e) {
      setErro(mensagemErro(e));
    } finally {
      setSalvando(false);
    }
  }

  function vender() {
    if (!novoCliente && !clienteId) return setErro("Selecione o cliente");
    if (novoCliente && (!nomeCliente.trim() || !telefoneCliente.trim()))
      return setErro("Informe nome e telefone do cliente");
    const valor = num(valorVenda);
    if (valor === null || valor < 0) return setErro("Valor da venda inválido");
    if (!dataEntrega) return setErro("Informe a data de entrega");
    void executar(() =>
      venderItemVitrineAction(item.id, {
        clienteId: novoCliente ? undefined : clienteId,
        novoClienteNome: novoCliente ? nomeCliente : undefined,
        novoClienteTelefone: novoCliente ? telefoneCliente : undefined,
        valorVenda: valor,
        dataEntrega,
        horaEntrega: horaEntrega || null,
        horaRetirada: horaRetirada || null,
        descricao,
      })
    );
  }

  function darBaixa() {
    if (!motivo) return setErro("Escolha o motivo");
    if (motivo === "outro" && !observacao.trim()) return setErro("Descreva o motivo");
    void executar(() => marcarNaoVendidoAction(item.id, motivo, observacao, dataBaixa));
  }

  function excluir() {
    void executar(() => excluirItemVitrineAction(item.id));
  }

  return (
    <div className="card p-4 space-y-3">
      <div className="flex items-start gap-2">
        <div className="flex-1 min-w-0">
          <p className="font-semibold text-sm text-gray-900">{item.nome_produto}</p>
          <p className="text-xs text-gray-500 mt-0.5">
            {TIPO_LABELS[item.tipo]} · {formatQuantidade(Number(item.quantidade), item.unidade_medida)} ·{" "}
            {diasNaVitrine(item.data_producao)}
          </p>
        </div>
        <span className="text-sm font-bold text-emerald-700 whitespace-nowrap">{formatCurrency(Number(item.valor))}</span>
        <button type="button" onClick={() => abrir("excluir")} disabled={salvando} aria-label="Excluir"
          className="p-1.5 rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-50 transition-colors">
          <Trash2 size={14} />
        </button>
      </div>

      <div className="flex gap-2">
        <button type="button" onClick={() => abrir("venda")}
          className={cn("flex-1 flex items-center justify-center gap-1.5 text-sm", painel === "venda" ? "btn-primary" : "btn-secondary")}>
          <ShoppingCart size={14} /> Vender
        </button>
        <button type="button" onClick={() => abrir("baixa")}
          className={cn("flex-1 flex items-center justify-center gap-1.5 text-sm", painel === "baixa" ? "btn-primary" : "btn-secondary")}>
          <Ban size={14} /> Não vendido
        </button>
      </div>

      {painel === "venda" && (
        <div className="border-t border-gray-100 pt-3 space-y-3">
          <div>
            <label className="label">Cliente *</label>
            {clientes.length > 0 && (
              <div className="flex gap-2 mb-2">
                <button type="button" onClick={() => setNovoCliente(false)} className={chip(!novoCliente)}>Existente</button>
                <button type="button" onClick={() => setNovoCliente(true)} className={chip(novoCliente)}>Novo</button>
              </div>
            )}
            {!novoCliente ? (
              <SeletorCliente
                clientes={clientes}
                clienteId={clienteId}
                onSelecionar={setClienteId}
                carregando={carregandoClientes}
                erro={erroClientes}
                onRecarregar={onRecarregarClientes}
                onCadastrarNovo={irParaCadastroDeCliente}
              />
            ) : (
              <div className="space-y-2">
                <input className="input" value={nomeCliente} onChange={(e) => setNomeCliente(e.target.value)} placeholder="Nome do cliente" />
                <input className="input" value={telefoneCliente} onChange={(e) => setTelefoneCliente(e.target.value)} placeholder="(11) 99999-9999" type="tel" />
              </div>
            )}
          </div>
          <div>
            <label className="label">Valor da venda (R$)</label>
            <input className="input" type="number" step="0.01" min="0" value={valorVenda} onChange={(e) => setValorVenda(e.target.value)} />
          </div>
          <div>
            <label className="label">Data de entrega *</label>
            <input className="input" type="date" value={dataEntrega} onChange={(e) => setDataEntrega(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Hora de entrega</label>
              <input className="input" type="time" value={horaEntrega} onChange={(e) => setHoraEntrega(e.target.value)} />
            </div>
            <div>
              <label className="label">Hora de retirada</label>
              <input className="input" type="time" value={horaRetirada} onChange={(e) => setHoraRetirada(e.target.value)} />
            </div>
          </div>
          <div>
            <label className="label">Observação</label>
            <textarea className="input" rows={2} value={descricao} onChange={(e) => setDescricao(e.target.value)} placeholder="Ex: endereço de entrega" />
          </div>
          <p className="text-[11px] text-gray-500">
            O pedido entra como <span className="font-medium">Feito</span> e segue para a entrega. A receita conta quando ele for marcado como entregue.
          </p>
          <button type="button" onClick={vender} disabled={salvando} className="btn-primary w-full">
            {salvando ? "Registrando..." : "Registrar venda"}
          </button>
        </div>
      )}

      {painel === "excluir" && (
        <ConfirmacaoInline
          titulo={`Excluir ${item.nome_produto} da vitrine?`}
          descricao="Use só para um cadastro feito por engano: o bolo some da vitrine e do relatório. Se ele não foi vendido, use Não vendido."
          rotuloConfirmar="Sim, excluir"
          rotuloProcessando="Excluindo..."
          processando={salvando}
          erro={erro}
          onConfirmar={excluir}
          onVoltar={() => { setPainel(null); setErro(""); }}
        />
      )}

      {painel === "baixa" && (
        <div className="border-t border-gray-100 pt-3 space-y-3">
          <div>
            <label className="label">Motivo *</label>
            <div className="grid grid-cols-2 gap-2">
              {(Object.keys(MOTIVO_LABELS) as MotivoNaoVendido[]).map((m) => (
                <button key={m} type="button" onClick={() => setMotivo(m)} className={chip(motivo === m)}>
                  {MOTIVO_LABELS[m]}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="label">Observação{motivo === "outro" ? " *" : ""}</label>
            <input className="input" value={observacao} onChange={(e) => setObservacao(e.target.value)} placeholder="Opcional" />
          </div>
          <div>
            <label className="label">Data</label>
            <input className="input" type="date" value={dataBaixa} onChange={(e) => setDataBaixa(e.target.value)} />
          </div>
          <button type="button" onClick={darBaixa} disabled={salvando} className="btn-primary w-full">
            {salvando ? "Salvando..." : "Confirmar não vendido"}
          </button>
        </div>
      )}

      {erro && painel !== "excluir" && <p className="text-sm text-red-600">{erro}</p>}
    </div>
  );
}

// ─── Vendidos e não vendidos recentes ────────────────────────────────────────

function ItemBaixado({ item }: { item: ItemVitrineComPedido }) {
  const router = useRouter();
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [, startTransition] = useTransition();
  const [confirmando, setConfirmando] = useState(false);
  const pedido = item.pedidos ?? null;
  const vendido = item.status === "vendido";

  async function desfazer() {
    setErro("");
    setSalvando(true);
    try {
      const result = vendido ? await desfazerVendaVitrineAction(item.id) : await desfazerNaoVendidoAction(item.id);
      if (result.error) return setErro(result.error);
      setConfirmando(false);
      startTransition(() => router.refresh());
    } catch (e) {
      setErro(mensagemErro(e));
    } finally {
      setSalvando(false);
    }
  }

  const podeDesfazer = !vendido || pedido?.status !== "entregue";

  return (
    <div className={cn("card p-3 space-y-1", !vendido && "bg-gray-50")}>
      <div className="flex items-start gap-2">
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-gray-900">{item.nome_produto}</p>
          <p className="text-xs text-gray-500">
            {formatQuantidade(Number(item.quantidade), item.unidade_medida)} · {item.data_baixa ? formatDate(item.data_baixa) : "—"}
          </p>
          {vendido ? (
            <div className="flex items-center gap-2 mt-1 flex-wrap">
              <span className="text-xs text-gray-700">
                Comprado por <span className="font-medium">{pedido?.clientes?.nome ?? "—"}</span>
              </span>
              {pedido && <StatusBadge status={pedido.status} />}
            </div>
          ) : (
            <p className="text-xs text-gray-700 mt-1">
              {item.motivo ? MOTIVO_LABELS[item.motivo] : "—"}
              {item.observacao ? ` · ${item.observacao}` : ""}
            </p>
          )}
        </div>
        <span className={cn("text-sm font-semibold whitespace-nowrap", vendido ? "text-emerald-700" : "text-gray-400 line-through")}>
          {formatCurrency(vendido ? Number(pedido?.valor_cobrado ?? item.valor) : Number(item.valor))}
        </span>
      </div>
      <div className="flex items-center gap-3 pt-1">
        {vendido && pedido && (
          <Link href={`/pedidos/${pedido.id}`} className="text-xs text-brand-600 font-medium flex items-center gap-1">
            <ExternalLink size={12} /> Abrir pedido
          </Link>
        )}
        {podeDesfazer && !confirmando && (
          <button type="button" onClick={() => { setConfirmando(true); setErro(""); }} disabled={salvando}
            className="text-xs text-gray-500 font-medium flex items-center gap-1 hover:text-gray-700">
            <Undo2 size={12} /> {vendido ? "Desfazer venda" : "Voltar para a vitrine"}
          </button>
        )}
      </div>
      {confirmando && (
        <ConfirmacaoInline
          titulo={vendido ? "Desfazer esta venda?" : "Voltar este bolo para a vitrine?"}
          descricao={
            vendido
              ? `O pedido de ${pedido?.clientes?.nome ?? "cliente"} será apagado e o bolo volta a ficar disponível.`
              : "A baixa como não vendido é desfeita e o bolo volta a ficar disponível."
          }
          rotuloConfirmar={vendido ? "Sim, desfazer" : "Sim, voltar"}
          rotuloProcessando={vendido ? "Desfazendo..." : "Voltando..."}
          processando={salvando}
          erro={erro}
          onConfirmar={() => void desfazer()}
          onVoltar={() => { setConfirmando(false); setErro(""); }}
        />
      )}
      {erro && !confirmando && <p className="text-xs text-red-600">{erro}</p>}
    </div>
  );
}
