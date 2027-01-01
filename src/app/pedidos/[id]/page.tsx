import { notFound } from "next/navigation";
import Link from "next/link";
import { createServerSupabaseClient } from "@/lib/supabaseServer";
import { StatusBadge } from "@/components/StatusBadge";
import { AlertaBadge } from "@/components/AlertaBadge";
import { ProntaEntregaBadge } from "@/components/ProntaEntregaBadge";
import { formatDate, formatTime, formatPhone, calcularValorFinal, valorTopperDoPedido, formatCurrency, pedidoNumero } from "@/lib/utils";
import { TIPO_LABELS, TOPPER_LABELS, STATUS_FLOW, type PedidoComCliente, type ItemPedido, type ProdutoComCategoria, type CategoriaProduto, type PagamentoPedido, type TaxaParcelamento } from "@/types/database";
import { Edit, CheckCircle, AlertCircle, MessageCircle, Phone, ArrowLeft, Lock, FileEdit, XCircle } from "lucide-react";
import { StatusActions } from "./StatusActions";
import { PrecificacaoForm } from "./PrecificacaoForm";
import { EntregaForm } from "./EntregaForm";
import { ImagensSection } from "./ImagensSection";
import { ItensForm } from "./ItensForm";
import { PagamentosSection } from "./PagamentosSection";
import { descreverPagamentos, arredondar, totalPago } from "@/lib/pagamentos";
import { hojeISO } from "@/lib/periodo";
import { erroLeituraPagamentos, isErroDeConexao } from "@/lib/erros";
import { PainelSemConexao } from "@/components/PainelSemConexao";

export const dynamic = "force-dynamic";
// Garante que nenhuma leitura do Supabase venha do cache de dados do Next.
export const fetchCache = "force-no-store";

export default async function PedidoDetailPage(props: { params: Promise<{ id: string }> }) {
  const supabase = createServerSupabaseClient();
  const params = await props.params;
  const { data: pedido, error } = await supabase
    .from("pedidos")
    .select("*, clientes(nome, telefone), toppers_pedido(valor), itens_pedido(valor_total)")
    .eq("id", params.id)
    .single();

  // Falha de rede não é pedido inexistente: mandar para o 404 faria parecer
  // que o pedido foi apagado.
  if (isErroDeConexao(error)) return <PainelSemConexao titulo="Não foi possível carregar o pedido" />;
  if (!pedido) notFound();

  const pedidoTyped = pedido as unknown as PedidoComCliente;

  // As consultas abaixo não dependem umas das outras: rodam em paralelo para
  // a página não somar a latência de cada ida ao banco.
  // A categoria vem junto (e a lista de categorias também) para o seletor de
  // item ter a mesma busca e os mesmos chips do lançamento do pedido.
  const [{ data: imagens }, { data: itens }, { data: produtos }, { data: categorias }, pagamentosResult, { data: taxas }] =
    await Promise.all([
      supabase.from("imagens_pedido").select("*").eq("pedido_id", params.id).order("created_at"),
      supabase.from("itens_pedido").select("*").eq("pedido_id", params.id).order("created_at"),
      supabase
        .from("produtos")
        .select("*, categorias_produto(nome, ordem)")
        .eq("ativo", true)
        .order("nome"),
      supabase.from("categorias_produto").select("*").eq("ativo", true).order("ordem").order("nome"),
      supabase.from("pagamentos_pedido").select("*").eq("pedido_id", params.id).order("data").order("created_at"),
      supabase.from("taxas_parcelamento").select("*"),
    ]);

  const cliente = pedidoTyped.clientes ?? null;
  const valorFinal = calcularValorFinal(pedidoTyped);
  const valorTopper = valorTopperDoPedido(pedidoTyped);
  const proximoStatus = STATUS_FLOW[pedidoTyped.status];
  const numero = pedidoNumero(pedidoTyped.created_at, pedidoTyped.id);

  const telefoneLimpo = cliente?.telefone?.replace(/\D/g, "") ?? "";
  const whatsappHref = telefoneLimpo ? `https://wa.me/55${telefoneLimpo}` : null;

  const isPago = pedidoTyped.status === "entregue" && pedidoTyped.valor_cobrado != null;
  const isEntregeSemValor = pedidoTyped.status === "entregue" && pedidoTyped.valor_cobrado == null;

  const pagamentos = (pagamentosResult.data ?? []) as PagamentoPedido[];
  // O valor manual da precificação também fica em `valor_cobrado`, antes mesmo
  // da entrega; o estimado só vale enquanto ninguém definiu o cobrado.
  const valorPedido = pedidoTyped.valor_cobrado ?? valorFinal;
  // Sem nenhum pagamento registrado (os pedidos antigos) não dá para dizer que
  // falta receber — só que a forma não foi informada.
  const faltaReceber =
    isPago && pagamentos.length > 0
      ? Math.max(0, arredondar(pedidoTyped.valor_cobrado! - totalPago(pagamentos)))
      : 0;

  const horaLabel = pedidoTyped.hora_entrega
    ? `Entrega: ${formatDate(pedidoTyped.data_entrega)} às ${formatTime(pedidoTyped.hora_entrega)}`
    : pedidoTyped.hora_retirada
    ? `Retirada: ${formatDate(pedidoTyped.data_entrega)} às ${formatTime(pedidoTyped.hora_retirada)}`
    : `Entrega: ${formatDate(pedidoTyped.data_entrega)}`;

  const isCancelado = pedidoTyped.status === "cancelado";
  const precisaPreco = pedidoTyped.status === "novo" || pedidoTyped.status === "produzindo";

  return (
    <div className="py-4 space-y-4">
      {/* Navegação de volta */}
      <div className="flex items-center gap-2 -mb-1">
        <Link
          href="/pedidos"
          className="flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-700 transition-colors py-1 pr-2 rounded-lg hover:bg-gray-100 -ml-1 min-h-[36px]"
        >
          <ArrowLeft size={15} />
          Pedidos
        </Link>
      </div>

      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-[10px] text-gray-400 font-mono mb-0.5">{numero}</p>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-xl font-bold text-gray-900">
              {cliente?.nome ?? pedidoTyped.nome_cliente ?? "Sem cliente"}
            </h1>
            <StatusBadge status={pedidoTyped.status} />
            {pedidoTyped.pronta_entrega && <ProntaEntregaBadge />}
            <AlertaBadge
              dataEntrega={pedidoTyped.data_entrega}
              status={pedidoTyped.status}
              horaEntrega={pedidoTyped.hora_entrega}
              horaRetirada={pedidoTyped.hora_retirada}
            />
          </div>
          <p className="text-sm text-gray-500 mt-0.5">{TIPO_LABELS[pedidoTyped.tipo]} • {horaLabel}</p>
        </div>
        <Link
          href={`/pedidos/${pedidoTyped.id}/editar`}
          className="btn-secondary flex items-center gap-1.5 text-sm px-3"
        >
          <Edit size={14} /> Editar
        </Link>
      </div>

      {/* Banner de rascunho */}
      {pedidoTyped.status === "rascunho" && (
        <div className="card p-4 bg-amber-50 border-amber-200 space-y-3">
          <div className="flex items-center gap-2.5">
            <FileEdit size={18} className="text-amber-500 flex-shrink-0" />
            <div>
              <p className="text-sm text-amber-800 font-semibold">Pedido incompleto</p>
              <p className="text-xs text-amber-600 mt-0.5">Complete as informações para iniciar o fluxo</p>
            </div>
          </div>
          <Link
            href={`/pedidos/${pedidoTyped.id}/editar`}
            className="btn-primary flex items-center justify-center gap-2 text-sm"
          >
            <Edit size={14} />
            Completar Pedido
          </Link>
        </div>
      )}

      {/* Banner de cancelado */}
      {isCancelado && (
        <div className="card p-4 bg-red-50 border-red-200 flex items-center gap-2.5">
          <XCircle size={18} className="text-red-500 flex-shrink-0" />
          <div>
            <p className="text-sm text-red-800 font-semibold">Pedido cancelado</p>
            <p className="text-xs text-red-600 mt-0.5">Histórico preservado — consulte a descrição para detalhes</p>
          </div>
        </div>
      )}

      {/* Banner de pagamento */}
      {isPago && faltaReceber > 0 && (
        <div className="card p-3 bg-orange-50 border-orange-200 flex items-center gap-2.5">
          <AlertCircle size={18} className="text-orange-400 flex-shrink-0" />
          <div>
            <p className="text-xs text-orange-700 font-medium">
              Pedido entregue — falta receber {formatCurrency(faltaReceber)}
            </p>
            <p className="text-base font-bold text-orange-800">{formatCurrency(pedidoTyped.valor_cobrado)}</p>
            <p className="text-xs text-orange-700">{descreverPagamentos(pagamentos)}</p>
          </div>
        </div>
      )}
      {isPago && faltaReceber === 0 && (
        <div className="card p-3 bg-emerald-50 border-emerald-200 flex items-center gap-2.5">
          <CheckCircle size={18} className="text-emerald-500 flex-shrink-0" />
          <div>
            <p className="text-xs text-emerald-700 font-medium">Pedido entregue e pago</p>
            <p className="text-base font-bold text-emerald-800">{formatCurrency(pedidoTyped.valor_cobrado)}</p>
            {!pagamentosResult.error && (
              <p className="text-xs text-emerald-700">
                {pagamentos.length > 0 ? descreverPagamentos(pagamentos) : "Forma de pagamento não informada"}
              </p>
            )}
          </div>
        </div>
      )}
      {isEntregeSemValor && (
        <div className="card p-3 bg-orange-50 border-orange-200 flex items-center gap-2.5">
          <AlertCircle size={18} className="text-orange-400 flex-shrink-0" />
          <p className="text-xs text-orange-700 font-medium">Pedido entregue — registre o valor cobrado abaixo</p>
        </div>
      )}

      {/* Cliente info */}
      {cliente ? (
        <div className="card p-4">
          <p className="text-xs text-gray-400 font-medium uppercase tracking-wide mb-3">Cliente</p>
          <p className="font-semibold text-sm text-gray-900 mb-3">{cliente.nome}</p>
          <div className="flex items-center gap-4">
            <a
              href={`tel:${cliente.telefone}`}
              className="flex items-center gap-2 text-sm text-brand-600 hover:text-brand-700 transition-colors py-2 font-medium"
            >
              <Phone size={15} />
              {formatPhone(cliente.telefone)}
            </a>
            {whatsappHref && (
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 text-sm text-green-600 hover:text-green-700 transition-colors py-2 font-medium"
              >
                <MessageCircle size={15} />
                WhatsApp
              </a>
            )}
          </div>
        </div>
      ) : pedidoTyped.nome_cliente ? (
        <div className="card p-4">
          <p className="text-xs text-gray-400 font-medium uppercase tracking-wide mb-3">Cliente</p>
          <p className="font-semibold text-sm text-gray-900">{pedidoTyped.nome_cliente}</p>
          <p className="text-xs text-gray-400 mt-1">Cadastro incompleto · Vincule ao completar o pedido</p>
        </div>
      ) : null}

      {/* Detalhes */}
      <div className="card p-4 space-y-3">
        <p className="text-xs text-gray-400 font-medium uppercase tracking-wide">Detalhes</p>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
          <div>
            <dt className="text-xs text-gray-400 mb-0.5">Tipo</dt>
            <dd className="font-medium text-gray-900">{TIPO_LABELS[pedidoTyped.tipo]}</dd>
          </div>
          <div>
            <dt className="text-xs text-gray-400 mb-0.5">Topper</dt>
            <dd className="font-medium text-gray-900">{TOPPER_LABELS[pedidoTyped.topper]}</dd>
          </div>
          {valorTopper != null && (
            <div>
              <dt className="text-xs text-gray-400 mb-0.5">Valor do topper</dt>
              <dd className="font-medium text-gray-900">{formatCurrency(valorTopper)}</dd>
            </div>
          )}
          {pedidoTyped.valor_brinde != null && (
            <div>
              <dt className="text-xs text-gray-400 mb-0.5">Brinde (receita)</dt>
              <dd className="font-medium text-gray-900">{formatCurrency(pedidoTyped.valor_brinde)}</dd>
            </div>
          )}
          {pedidoTyped.peso && (
            <div>
              <dt className="text-xs text-gray-400 mb-0.5">Peso</dt>
              <dd className="font-medium text-gray-900">{pedidoTyped.peso} kg</dd>
            </div>
          )}
          {pedidoTyped.quantidade && (
            <div>
              <dt className="text-xs text-gray-400 mb-0.5">Quantidade</dt>
              <dd className="font-medium text-gray-900">{pedidoTyped.quantidade} un.</dd>
            </div>
          )}
          {pedidoTyped.hora_entrega && (
            <div>
              <dt className="text-xs text-gray-400 mb-0.5">Hora de Entrega</dt>
              <dd className="font-medium text-gray-900">{formatTime(pedidoTyped.hora_entrega)}</dd>
            </div>
          )}
          {pedidoTyped.hora_retirada && (
            <div>
              <dt className="text-xs text-gray-400 mb-0.5">Hora de Retirada</dt>
              <dd className="font-medium text-gray-900">{formatTime(pedidoTyped.hora_retirada)}</dd>
            </div>
          )}
          {valorFinal != null && (
            <div className="col-span-2">
              <dt className="text-xs text-gray-400 mb-0.5">Valor estimado</dt>
              <dd className="font-semibold text-emerald-700 text-base">{formatCurrency(valorFinal)}</dd>
              {/* Sem esta nota o valor estimado parece divergir da soma dos
                  itens, que não conta o topper. */}
              {valorTopper != null && (
                <p className="text-[11px] text-gray-400 mt-0.5">
                  Inclui {formatCurrency(valorTopper)} do topper
                </p>
              )}
              {pedidoTyped.valor_brinde != null && (
                <p className="text-[11px] text-gray-400 mt-0.5">
                  Inclui {formatCurrency(pedidoTyped.valor_brinde)} do topper de brinde
                </p>
              )}
            </div>
          )}
        </dl>
        {pedidoTyped.descricao && (
          <div className="pt-1 border-t border-gray-100">
            <p className="text-xs text-gray-400 mb-1.5">Descrição</p>
            <p className="text-sm text-gray-700 whitespace-pre-wrap leading-relaxed">{pedidoTyped.descricao}</p>
          </div>
        )}
      </div>

      {/* Itens */}
      <ItensForm
        pedidoId={pedidoTyped.id}
        produtos={(produtos ?? []) as unknown as ProdutoComCategoria[]}
        categorias={(categorias ?? []) as CategoriaProduto[]}
        itens={(itens ?? []) as ItemPedido[]}
      />

      {/* Imagens */}
      <ImagensSection pedidoId={pedidoTyped.id} imagens={imagens ?? []} driveFolderId={pedidoTyped.drive_folder_id} />

      {/* Precificação — aparece quando status = feito ou entregue */}
      {!isCancelado && (pedidoTyped.status === "feito" || pedidoTyped.status === "entregue") && (
        <PrecificacaoForm
          pedido={pedidoTyped}
          itens={(itens ?? []) as ItemPedido[]}
          valorTopper={(valorTopper ?? 0) + (pedidoTyped.valor_brinde ?? 0)}
        />
      )}

      {/* Hint de precificação quando status ainda não chegou em "feito" */}
      {!isCancelado && precisaPreco && (
        <div className="flex items-center gap-2.5 px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-500">
          <Lock size={13} className="flex-shrink-0 text-gray-400" />
          Precificação disponível após marcar como <span className="font-medium text-gray-700">Feito</span>
        </div>
      )}

      {/* Entrega */}
      {!isCancelado && pedidoTyped.status === "entregue" && (
        <EntregaForm pedido={pedidoTyped} valorFinal={valorFinal} />
      )}

      {/* Pagamento — em qualquer etapa, para o sinal poder entrar antes da entrega */}
      {(!isCancelado || pagamentos.length > 0) && (
        <PagamentosSection
          pedidoId={pedidoTyped.id}
          pagamentos={pagamentos}
          valorPedido={valorPedido}
          taxas={(taxas ?? []) as TaxaParcelamento[]}
          hoje={hojeISO()}
          podeAdicionar={!isCancelado}
          erroLeitura={erroLeituraPagamentos(pagamentosResult.error)}
        />
      )}

      {/* Status */}
      <StatusActions pedidoId={pedidoTyped.id} currentStatus={pedidoTyped.status} proximoStatus={proximoStatus} />
    </div>
  );
}
