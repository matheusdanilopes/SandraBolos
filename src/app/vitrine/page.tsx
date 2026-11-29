import Link from "next/link";
import { format, subDays } from "date-fns";
import { Store, BarChart3 } from "lucide-react";
import { createServerSupabaseClient } from "@/lib/supabaseServer";
import { houveErroDeConexao } from "@/lib/erros";
import { AvisoConexao } from "@/components/AvisoConexao";
import type { CategoriaProduto, ItemVitrineComPedido, ProdutoComCategoria } from "@/types/database";
import { VitrineClient } from "./VitrineClient";

export const dynamic = "force-dynamic";

/** Quantos dias de vendas e baixas aparecem na lista de "recentes". */
const DIAS_RECENTES = 15;

export default async function VitrinePage() {
  const supabase = createServerSupabaseClient();
  const desde = format(subDays(new Date(), DIAS_RECENTES), "yyyy-MM-dd");

  const [disponiveisResult, recentesResult, clientesResult, produtosResult, categoriasResult] =
    await Promise.all([
      supabase
        .from("vitrine")
        .select("*")
        .eq("status", "disponivel")
        .order("data_producao", { ascending: true })
        .order("created_at", { ascending: true }),
      supabase
        .from("vitrine")
        .select("*, pedidos(id, status, valor_cobrado, clientes(nome))")
        .neq("status", "disponivel")
        .gte("data_baixa", desde)
        .order("data_baixa", { ascending: false })
        .order("created_at", { ascending: false }),
      supabase.from("clientes").select("id, nome, telefone").order("nome"),
      supabase
        .from("produtos")
        .select("*, categorias_produto(nome, ordem)")
        .eq("ativo", true)
        .order("nome"),
      supabase.from("categorias_produto").select("*").eq("ativo", true).order("ordem").order("nome"),
    ]);

  const semConexao = houveErroDeConexao(
    disponiveisResult,
    recentesResult,
    clientesResult,
    produtosResult,
    categoriasResult
  );

  const disponiveis = (disponiveisResult.data ?? []) as unknown as ItemVitrineComPedido[];
  const recentes = (recentesResult.data ?? []) as unknown as ItemVitrineComPedido[];

  return (
    <div className="py-4 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="bg-brand-100 rounded-xl p-2.5 flex-shrink-0">
            <Store className="text-brand-600" size={20} />
          </div>
          <div>
            <h1 className="text-xl font-bold text-gray-900">Vitrine</h1>
            <p className="text-xs text-gray-500 mt-0.5">
              {disponiveis.length === 0
                ? "Nenhum bolo disponível"
                : `${disponiveis.length} bolo${disponiveis.length !== 1 ? "s" : ""} de pronta entrega disponíve${disponiveis.length !== 1 ? "is" : "l"}`}
            </p>
          </div>
        </div>
        <Link href="/vitrine/relatorio" className="btn-secondary flex items-center gap-1.5 text-sm px-3">
          <BarChart3 size={14} /> Relatório
        </Link>
      </div>

      {semConexao && <AvisoConexao detalhe="As listas podem estar incompletas." />}

      <VitrineClient
        disponiveis={disponiveis}
        recentes={recentes}
        diasRecentes={DIAS_RECENTES}
        clientes={clientesResult.data ?? []}
        produtos={(produtosResult.data ?? []) as unknown as ProdutoComCategoria[]}
        categorias={(categoriasResult.data ?? []) as CategoriaProduto[]}
      />
    </div>
  );
}
