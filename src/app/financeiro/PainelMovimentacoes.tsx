"use client";

import { useState, type ReactNode } from "react";
import { AlertCircle, Store, ClipboardList } from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import { TIPOS_PAGAMENTO, TIPO_PAGAMENTO_LABELS, type TipoPagamento } from "@/lib/pagamentos";
import type { CustoComCategoria, CategoriaCusto } from "@/types/database";
import type { PeriodoRange } from "@/lib/periodo";
import type { ResumoPrevisto } from "@/lib/receitaFutura";
import { Chip, ListaFinanceira, type LinhaFinanceira } from "./ListaFinanceira";
import { CustosSection, type ResumoToppers } from "./CustosSection";

export type Aba = "entregas" | "receber" | "previsto" | "custos" | "cancelados";

/** De onde veio a entrega: encomenda ou bolo da vitrine. */
type Origem = "todas" | "encomenda" | "pronta_entrega";

/** Forma em que a entrega foi paga. "nenhuma" são as sem pagamento registrado. */
type FiltroPagamento = "todas" | TipoPagamento | "nenhuma";

function temPagamento(linha: LinhaFinanceira, filtro: FiltroPagamento): boolean {
  if (filtro === "todas") return true;
  const tipos = linha.tiposPagamento ?? [];
  return filtro === "nenhuma" ? tipos.length === 0 : tipos.includes(filtro);
}

function somarLinhas(linhas: LinhaFinanceira[]): number {
  return linhas.reduce((acc, l) => acc + (l.valor ?? 0), 0);
}

interface Props {
  abaInicial: Aba;
  periodo: PeriodoRange;
  entregas: { linhas: LinhaFinanceira[]; total: number };
  aReceber: { linhas: LinhaFinanceira[]; total: number };
  /** Pedidos confirmados com entrega no período que ainda não saíram. */
  previsto: { linhas: LinhaFinanceira[]; resumo: ResumoPrevisto };
  custos: {
    itens: CustoComCategoria[];
    categorias: CategoriaCusto[];
    /** Custos lançados + toppers pagos no período. */
    total: number;
    toppers: ResumoToppers;
  };
  cancelados: { linhas: LinhaFinanceira[]; valorPerdido: number };
}

/**
 * As listas do financeiro numa área só, uma de cada vez.
 *
 * Antes cada lista era um bloco empilhado (custos, a receber, entregas,
 * cancelados) e, num período longo, a tela virava uma rolagem sem fim até
 * chegar em toppers e na evolução mensal. Nas abas o total de cada grupo fica
 * sempre à vista, e só a lista escolhida ocupa espaço.
 */
export function PainelMovimentacoes({
  abaInicial,
  periodo,
  entregas,
  aReceber,
  previsto,
  custos,
  cancelados,
}: Props) {
  const [abaEscolhida, setAba] = useState<Aba>(abaInicial);
  const [soSemValor, setSoSemValor] = useState(false);
  const [origem, setOrigem] = useState<Origem>("todas");
  const [pagamento, setPagamento] = useState<FiltroPagamento>("todas");

  // Trocar de mês não remonta o painel: os filtros do mês anterior (origem,
  // "só sem valor") seguiam ligados e escondiam linhas do mês novo.
  const chavePeriodo = `${periodo.inicio}_${periodo.fim}`;
  const [periodoAnterior, setPeriodoAnterior] = useState(chavePeriodo);
  if (periodoAnterior !== chavePeriodo) {
    setPeriodoAnterior(chavePeriodo);
    setOrigem("todas");
    setPagamento("todas");
    setSoSemValor(false);
  }

  // O "só sem valor" é da lista anterior: numa origem sem pendências ele
  // deixaria a lista vazia e o botão para desligá-lo escondido.
  function trocarOrigem(nova: Origem) {
    setOrigem(nova);
    setPagamento("todas");
    setSoSemValor(false);
  }

  function trocarPagamento(novo: FiltroPagamento) {
    setPagamento(novo);
    setSoSemValor(false);
  }

  const entregasSemValor = entregas.linhas.filter((l) => l.valor == null);
  const entregasEncomenda = entregas.linhas.filter((l) => !l.prontaEntrega);
  const entregasProntaEntrega = entregas.linhas.filter((l) => l.prontaEntrega);
  const entregasDaOrigem =
    origem === "encomenda" ? entregasEncomenda : origem === "pronta_entrega" ? entregasProntaEntrega : entregas.linhas;
  // Só as formas que aparecem na lista. Sem nenhum pagamento registrado o filtro
  // teria uma opção só, então nem aparece.
  const opcoesPagamento = [...TIPOS_PAGAMENTO, "nenhuma" as const]
    .map((tipo) => ({ tipo, quantidade: entregasDaOrigem.filter((l) => temPagamento(l, tipo)).length }))
    .filter((o) => o.quantidade > 0);
  const mostrarFiltroPagamento = opcoesPagamento.some((o) => o.tipo !== "nenhuma");
  // A forma escolhida pode sumir da lista quando um pagamento é removido.
  const pagamentoAtivo = opcoesPagamento.some((o) => o.tipo === pagamento) ? pagamento : "todas";
  const entregasDoPagamento = entregasDaOrigem.filter((l) => temPagamento(l, pagamentoAtivo));
  const semValorDaOrigem = entregasDoPagamento.filter((l) => l.valor == null);
  const entregasVisiveis = soSemValor ? semValorDaOrigem : entregasDoPagamento;
  const receberSemValor = aReceber.linhas.filter((l) => l.valor == null).length;

  const abas: { id: Aba; rotulo: string; valor: string; cor: string; alerta?: boolean }[] = [
    {
      id: "entregas",
      rotulo: "Entregas",
      valor: formatCurrency(entregas.total),
      cor: "text-emerald-600",
      alerta: entregasSemValor.length > 0,
    },
    { id: "receber", rotulo: "A receber", valor: formatCurrency(aReceber.total), cor: "text-blue-600" },
  ];
  // Num período que já passou não há nada previsto — a aba só apareceria vazia.
  if (previsto.linhas.length > 0) {
    abas.push({
      id: "previsto",
      rotulo: "Previsto",
      valor: formatCurrency(previsto.resumo.total),
      cor: "text-emerald-500",
    });
  }
  abas.push({ id: "custos", rotulo: "Custos", valor: formatCurrency(custos.total), cor: "text-rose-600" });
  if (cancelados.linhas.length > 0) {
    abas.push({
      id: "cancelados",
      rotulo: "Cancelados",
      valor: String(cancelados.linhas.length),
      cor: "text-gray-500",
    });
  }

  // A aba escolhida some num mês sem previsto ou sem cancelados; continuar nela
  // deixava o painel do mês novo sem nenhuma aba marcada. Cai na aba que o
  // servidor sugere para o período.
  const aba = abas.some((a) => a.id === abaEscolhida) ? abaEscolhida : abaInicial;

  return (
    <section className="card overflow-hidden" aria-label="Movimentações">
      <div role="tablist" className="flex overflow-x-auto scrollbar-none border-b border-gray-100 bg-gray-50/60">
        {abas.map((a) => {
          const ativa = aba === a.id;
          return (
            <button
              key={a.id}
              role="tab"
              id={`aba-${a.id}`}
              aria-selected={ativa}
              aria-controls={`painel-${a.id}`}
              onClick={() => setAba(a.id)}
              className={`relative flex-1 min-w-[76px] flex flex-col items-center gap-0.5 px-2 pt-2.5 pb-2 border-b-2 -mb-px transition-colors duration-200 ${
                ativa ? "border-brand-600 bg-white" : "border-transparent hover:bg-white/70"
              }`}
            >
              <span className={`text-[11px] font-medium whitespace-nowrap ${ativa ? "text-gray-900" : "text-gray-500"}`}>
                {a.rotulo}
              </span>
              <span
                className={`text-xs font-semibold tabular-nums whitespace-nowrap ${ativa ? a.cor : "text-gray-400"}`}
              >
                {a.valor}
              </span>
              {a.alerta && (
                <span className="absolute top-2 right-2 w-1.5 h-1.5 rounded-full bg-orange-400" aria-label="há entregas sem valor" />
              )}
            </button>
          );
        })}
      </div>

      {/* A chave do período remonta as listas: o "ver mais" e o formulário de
          custo (com a data do mês anterior) não passam para o mês novo. */}
      <div
        key={chavePeriodo}
        role="tabpanel"
        id={`painel-${aba}`}
        aria-labelledby={`aba-${aba}`}
        className="p-4 space-y-3"
      >
        {aba === "entregas" && (
          <>
            <Resumo>
              {entregas.linhas.length} entrega{entregas.linhas.length !== 1 ? "s" : ""} em {periodo.label}
            </Resumo>

            {/* Totalizador por origem: quanto veio de encomenda e quanto da vitrine. */}
            <div className="grid grid-cols-2 gap-2">
              <TotalOrigem
                ativo={origem === "encomenda"}
                onClick={() => trocarOrigem(origem === "encomenda" ? "todas" : "encomenda")}
                icone={<ClipboardList size={12} />}
                rotulo="Encomendas"
                quantidade={entregasEncomenda.length}
                total={somarLinhas(entregasEncomenda)}
              />
              <TotalOrigem
                ativo={origem === "pronta_entrega"}
                onClick={() => trocarOrigem(origem === "pronta_entrega" ? "todas" : "pronta_entrega")}
                icone={<Store size={12} />}
                rotulo="Pronta entrega"
                quantidade={entregasProntaEntrega.length}
                total={somarLinhas(entregasProntaEntrega)}
              />
            </div>

            {/* Os próprios cartões filtram; aqui só a indicação e a volta para todas. */}
            {origem !== "todas" && (
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-gray-600">
                  Mostrando só {origem === "encomenda" ? "encomendas" : "pronta entrega"}
                </span>
                <button
                  type="button"
                  onClick={() => trocarOrigem("todas")}
                  className="font-medium text-brand-600 hover:text-brand-700"
                >
                  Ver todas
                </button>
              </div>
            )}

            {mostrarFiltroPagamento && (
              <div
                role="group"
                aria-label="Filtrar por forma de pagamento"
                className="flex gap-1.5 overflow-x-auto scrollbar-none -mx-4 px-4"
              >
                <Chip ativo={pagamentoAtivo === "todas"} onClick={() => trocarPagamento("todas")}>
                  Todas as formas
                </Chip>
                {opcoesPagamento.map((o) => (
                  <Chip key={o.tipo} ativo={pagamentoAtivo === o.tipo} onClick={() => trocarPagamento(o.tipo)}>
                    {o.tipo === "nenhuma" ? "Não informado" : TIPO_PAGAMENTO_LABELS[o.tipo]} · {o.quantidade}
                  </Chip>
                ))}
              </div>
            )}

            {semValorDaOrigem.length > 0 && (
              <div className="space-y-2">
                <div className="flex gap-1.5">
                  <Chip ativo={!soSemValor} onClick={() => setSoSemValor(false)}>
                    Com e sem valor
                  </Chip>
                  <Chip ativo={soSemValor} onClick={() => setSoSemValor(true)} alerta>
                    <AlertCircle size={11} />
                    {semValorDaOrigem.length} sem valor
                  </Chip>
                </div>
                {/* Receita que existiu e não foi contada: a receita e o ticket ficam menores que o real. */}
                {soSemValor && (
                  <p className="text-xs text-orange-700 bg-orange-50 border border-orange-100 rounded-lg px-3 py-2">
                    Estas entregas não têm o valor cobrado registrado, então a receita e o ticket médio
                    estão menores do que o real. Abra cada pedido e informe o valor.
                  </p>
                )}
              </div>
            )}

            <ListaFinanceira
              key={`${origem}-${pagamentoAtivo}-${soSemValor ? "sem-valor" : "todas"}`}
              linhas={entregasVisiveis}
              corValor="text-emerald-600"
              mostrarSinal
              vazio={`Nenhuma entrega em ${periodo.label}.`}
            />
          </>
        )}

        {aba === "receber" && (
          <>
            {/* Sem esta linha a conta não fecha: soma-se "a receber" à receita do
                período e o total não bate com nada que a tela mostra. */}
            <Resumo>
              Pedidos prontos esperando entrega — não depende do período
              {receberSemValor > 0 && (
                <span className="text-orange-500"> · {receberSemValor} sem valor</span>
              )}
            </Resumo>
            <ListaFinanceira
              linhas={aReceber.linhas}
              corValor="text-blue-600"
              vazio="Nenhum pedido pronto aguardando entrega."
            />
          </>
        )}

        {aba === "previsto" && (
          <>
            {/* Os prontos daqui também estão em "a receber": lá a lista é de
                todos os prontos, aqui só os com entrega no período. */}
            <Resumo>
              Confirmados com entrega em {periodo.label} — viram receita quando entregues
              {previsto.resumo.prontos.quantidade > 0 &&
                ` · ${formatCurrency(previsto.resumo.prontos.valor)} já prontos`}
              {previsto.resumo.semValor > 0 && (
                <span className="text-orange-500"> · {previsto.resumo.semValor} sem valor</span>
              )}
            </Resumo>
            {previsto.resumo.atrasados.quantidade > 0 && (
              <p className="text-xs text-red-700 bg-red-50 border border-red-100 rounded-lg px-3 py-2">
                {previsto.resumo.atrasados.quantidade} pedido
                {previsto.resumo.atrasados.quantidade !== 1 ? "s" : ""} com a data de entrega já passada
                ({formatCurrency(previsto.resumo.atrasados.valor)}). Se já foram entregues, marque no
                pedido para o valor entrar na receita.
              </p>
            )}
            <ListaFinanceira
              linhas={previsto.linhas}
              corValor="text-emerald-500"
              vazio={`Nenhum pedido previsto em ${periodo.label}.`}
            />
          </>
        )}

        {aba === "custos" && (
          <CustosSection
            custos={custos.itens}
            categorias={custos.categorias}
            periodo={periodo}
            toppers={custos.toppers}
          />
        )}

        {aba === "cancelados" && (
          <>
            {/* Todos os números da tela ignoram o cancelado. Sem dizer isso, um mês
                com cancelamentos parece só um mês fraco, e não dá para saber se o
                app descontou ou esqueceu de contar. */}
            <Resumo>
              Fora de todos os números de {periodo.label}
              {cancelados.valorPerdido > 0 &&
                ` · ${formatCurrency(cancelados.valorPerdido)} deixaram de entrar`}
            </Resumo>
            <ListaFinanceira
              linhas={cancelados.linhas}
              corValor="text-gray-400 line-through"
              vazio="Nenhum pedido cancelado no período."
            />
          </>
        )}
      </div>
    </section>
  );
}

/** Total de uma origem; tocar filtra a lista por ela (tocar de novo volta a todas). */
function TotalOrigem({
  ativo,
  onClick,
  icone,
  rotulo,
  quantidade,
  total,
}: {
  ativo: boolean;
  onClick: () => void;
  icone: ReactNode;
  rotulo: string;
  quantidade: number;
  total: number;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={ativo}
      className={`text-left rounded-lg border px-3 py-2 transition-colors duration-200 ${
        ativo ? "border-emerald-300 bg-emerald-50" : "border-gray-200 bg-white hover:bg-gray-50"
      }`}
    >
      <span className="flex items-center gap-1 text-[11px] font-medium text-gray-500">
        {icone}
        {rotulo}
      </span>
      <span className="block text-sm font-bold text-emerald-700 tabular-nums">{formatCurrency(total)}</span>
      <span className="block text-[11px] text-gray-400">
        {quantidade} entrega{quantidade !== 1 ? "s" : ""}
      </span>
    </button>
  );
}

function Resumo({ children }: { children: ReactNode }) {
  return <p className="text-xs text-gray-400">{children}</p>;
}
