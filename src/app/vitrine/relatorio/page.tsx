import Link from "next/link";
import { cookies } from "next/headers";
import { ArrowLeft, BarChart3 } from "lucide-react";
import { createServerSupabaseClient } from "@/lib/supabaseServer";
import { isErroDeConexao } from "@/lib/erros";
import { AvisoConexao } from "@/components/AvisoConexao";
import { PeriodoSeletor } from "@/components/PeriodoSeletor";
import { getPeriodoRange, isValidPreset } from "@/lib/periodo";
import { formatCurrency, formatDate } from "@/lib/utils";
import {
  MOTIVO_LABELS,
  type ItemVitrineComPedido,
  type MotivoNaoVendido,
} from "@/types/database";

export const dynamic = "force-dynamic";

interface LinhaProduto {
  nome: string;
  produzidos: number;
  vendidos: number;
  naoVendidos: number;
  disponiveis: number;
  valorVendido: number;
  valorPerdido: number;
}

/** Valor que entrou com a venda: o combinado no pedido, senão o do bolo. */
function valorVenda(item: ItemVitrineComPedido): number {
  const pedido = item.pedidos;
  if (pedido?.valor_cobrado != null) return Number(pedido.valor_cobrado);
  return Number(item.valor);
}

/** Percentual de venda entre os que já tiveram destino (vendido ou não). */
function taxa(vendidos: number, naoVendidos: number): string {
  const base = vendidos + naoVendidos;
  if (base === 0) return "—";
  return `${Math.round((vendidos / base) * 100)}%`;
}

export default async function RelatorioVitrinePage() {
  const cookieStore = await cookies();
  const presetRaw = cookieStore.get("sb_periodo")?.value ?? "mes_atual";
  const preset = isValidPreset(presetRaw) ? presetRaw : "mes_atual";
  const de = cookieStore.get("sb_periodo_de")?.value;
  const ate = cookieStore.get("sb_periodo_ate")?.value;
  const periodo = getPeriodoRange(preset, de, ate);

  const supabase = createServerSupabaseClient();
  // O período é o da produção: o relatório responde "do que foi feito nesses
  // dias, quanto vendeu e quanto sobrou".
  const { data, error } = await supabase
    .from("vitrine")
    .select("*, pedidos(id, status, valor_cobrado, clientes(nome))")
    .gte("data_producao", periodo.inicio)
    .lte("data_producao", periodo.fim)
    .order("data_producao", { ascending: false });

  const itens = (data ?? []) as unknown as ItemVitrineComPedido[];
  const vendidos = itens.filter((i) => i.status === "vendido");
  const naoVendidos = itens.filter((i) => i.status === "nao_vendido");
  const disponiveis = itens.filter((i) => i.status === "disponivel");

  const totalVendido = vendidos.reduce((s, i) => s + valorVenda(i), 0);
  const totalPerdido = naoVendidos.reduce((s, i) => s + Number(i.valor), 0);

  const porProduto = new Map<string, LinhaProduto>();
  for (const item of itens) {
    const linha =
      porProduto.get(item.nome_produto) ??
      { nome: item.nome_produto, produzidos: 0, vendidos: 0, naoVendidos: 0, disponiveis: 0, valorVendido: 0, valorPerdido: 0 };
    linha.produzidos += 1;
    if (item.status === "vendido") {
      linha.vendidos += 1;
      linha.valorVendido += valorVenda(item);
    } else if (item.status === "nao_vendido") {
      linha.naoVendidos += 1;
      linha.valorPerdido += Number(item.valor);
    } else {
      linha.disponiveis += 1;
    }
    porProduto.set(item.nome_produto, linha);
  }
  const linhas = [...porProduto.values()].sort((a, b) => b.produzidos - a.produzidos || a.nome.localeCompare(b.nome));

  const porMotivo = new Map<MotivoNaoVendido, { qtd: number; valor: number }>();
  for (const item of naoVendidos) {
    if (!item.motivo) continue;
    const atual = porMotivo.get(item.motivo) ?? { qtd: 0, valor: 0 };
    atual.qtd += 1;
    atual.valor += Number(item.valor);
    porMotivo.set(item.motivo, atual);
  }

  return (
    <div className="py-4 space-y-4">
      <Link href="/vitrine" className="flex items-center gap-1 text-sm text-gray-500">
        <ArrowLeft size={14} /> Vitrine
      </Link>

      <div className="flex items-center gap-3">
        <div className="bg-brand-100 rounded-xl p-2.5 flex-shrink-0">
          <BarChart3 className="text-brand-600" size={20} />
        </div>
        <div>
          <h1 className="text-xl font-bold text-gray-900">Relatório da vitrine</h1>
          <p className="text-xs text-gray-500 mt-0.5">Bolos de pronta entrega feitos no período</p>
        </div>
      </div>

      <div className="card px-3 py-2">
        <PeriodoSeletor currentPreset={preset} currentDe={de} currentAte={ate} />
      </div>

      {isErroDeConexao(error) && <AvisoConexao detalhe="O relatório pode estar incompleto." />}

      {/* Resumo */}
      <div className="grid grid-cols-2 gap-2">
        <Resumo titulo="Produzidos" valor={String(itens.length)} />
        <Resumo titulo="Taxa de venda" valor={taxa(vendidos.length, naoVendidos.length)} />
        <Resumo titulo="Vendidos" valor={String(vendidos.length)} detalhe={formatCurrency(totalVendido)} cor="text-emerald-700" />
        <Resumo titulo="Não vendidos" valor={String(naoVendidos.length)} detalhe={formatCurrency(totalPerdido)} cor="text-red-600" />
      </div>
      {disponiveis.length > 0 && (
        <p className="text-xs text-gray-500">
          {disponiveis.length} bolo{disponiveis.length !== 1 ? "s" : ""} deste período ainda na vitrine — não entra{disponiveis.length !== 1 ? "m" : ""} na taxa de venda.
        </p>
      )}

      {itens.length === 0 ? (
        <div className="card p-6 text-center text-sm text-gray-400">Nenhum bolo de pronta entrega no período.</div>
      ) : (
        <>
          {/* Por produto */}
          <section className="card p-4 space-y-2">
            <h2 className="font-semibold text-sm text-gray-700">Por produto</h2>
            <div className="overflow-x-auto -mx-1">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-gray-500 text-left">
                    <th className="px-1 py-1 font-medium">Produto</th>
                    <th className="px-1 py-1 font-medium text-right">Feitos</th>
                    <th className="px-1 py-1 font-medium text-right">Vend.</th>
                    <th className="px-1 py-1 font-medium text-right">Não vend.</th>
                    <th className="px-1 py-1 font-medium text-right">Disp.</th>
                    <th className="px-1 py-1 font-medium text-right">%</th>
                  </tr>
                </thead>
                <tbody>
                  {linhas.map((l) => (
                    <tr key={l.nome} className="border-t border-gray-100">
                      <td className="px-1 py-1.5 text-gray-900">{l.nome}</td>
                      <td className="px-1 py-1.5 text-right tabular-nums">{l.produzidos}</td>
                      <td className="px-1 py-1.5 text-right tabular-nums text-emerald-700">{l.vendidos}</td>
                      <td className="px-1 py-1.5 text-right tabular-nums text-red-600">{l.naoVendidos}</td>
                      <td className="px-1 py-1.5 text-right tabular-nums text-gray-500">{l.disponiveis}</td>
                      <td className="px-1 py-1.5 text-right tabular-nums font-medium">{taxa(l.vendidos, l.naoVendidos)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Motivos */}
          {naoVendidos.length > 0 && (
            <section className="card p-4 space-y-2">
              <h2 className="font-semibold text-sm text-gray-700">Não vendidos por motivo</h2>
              {[...porMotivo.entries()]
                .sort((a, b) => b[1].qtd - a[1].qtd)
                .map(([motivo, { qtd, valor }]) => (
                  <div key={motivo} className="flex items-center justify-between text-sm">
                    <span className="text-gray-700">{MOTIVO_LABELS[motivo]}</span>
                    <span className="text-gray-500 tabular-nums">
                      {qtd} · {formatCurrency(valor)}
                    </span>
                  </div>
                ))}
            </section>
          )}

          {/* Quem comprou */}
          {vendidos.length > 0 && (
            <section className="card p-4 space-y-2">
              <h2 className="font-semibold text-sm text-gray-700">Quem comprou</h2>
              {vendidos.map((item) => (
                <Link
                  key={item.id}
                  href={item.pedidos ? `/pedidos/${item.pedidos.id}` : "/vitrine"}
                  className="flex items-center justify-between gap-2 text-sm border-t border-gray-100 pt-2 first-of-type:border-0 first-of-type:pt-0"
                >
                  <span className="min-w-0">
                    <span className="block font-medium text-gray-900 truncate">{item.pedidos?.clientes?.nome ?? "—"}</span>
                    <span className="block text-xs text-gray-500 truncate">
                      {item.nome_produto} · {item.data_baixa ? formatDate(item.data_baixa) : "—"}
                    </span>
                  </span>
                  <span className="text-emerald-700 font-semibold tabular-nums whitespace-nowrap">
                    {formatCurrency(valorVenda(item))}
                  </span>
                </Link>
              ))}
            </section>
          )}
        </>
      )}
    </div>
  );
}

function Resumo({ titulo, valor, detalhe, cor }: { titulo: string; valor: string; detalhe?: string; cor?: string }) {
  return (
    <div className="card p-3">
      <p className="text-[11px] text-gray-500 font-medium">{titulo}</p>
      <p className={`text-xl font-bold ${cor ?? "text-gray-900"}`}>{valor}</p>
      {detalhe && <p className="text-xs text-gray-500 tabular-nums">{detalhe}</p>}
    </div>
  );
}
