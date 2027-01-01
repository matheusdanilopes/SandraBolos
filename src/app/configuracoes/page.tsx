import { createServerSupabaseClient } from "@/lib/supabaseServer";
import { CategoriasSection } from "./CategoriasSection";
import { CategoriasProdutoSection } from "./CategoriasProdutoSection";
import { TaxasParcelamentoSection } from "./TaxasParcelamentoSection";
import { FotosCardapioSection } from "./FotosCardapioSection";
import type { CategoriaCusto, CategoriaProduto, CardapioFoto, TaxaParcelamento } from "@/types/database";
import { houveErroDeConexao } from "@/lib/erros";
import { AvisoConexao } from "@/components/AvisoConexao";

export const dynamic = "force-dynamic";

export default async function ConfiguracoesPage() {
  const supabase = createServerSupabaseClient();
  const [
    categoriasCustoResult,
    categoriasProdutoResult,
    fotosResult,
    taxasResult,
  ] = await Promise.all([
    supabase.from("categorias_custo").select("*").order("nome"),
    supabase.from("categorias_produto").select("*").order("ordem").order("nome"),
    createServerSupabaseClient()
      .from("cardapio_fotos")
      .select("*")
      .order("ordem")
      .order("created_at"),
    supabase.from("taxas_parcelamento").select("*").order("parcelas"),
  ]);

  const { data: categoriasCusto } = categoriasCustoResult;
  const { data: categoriasProduto } = categoriasProdutoResult;
  const { data: fotosData } = fotosResult;
  const semConexao = houveErroDeConexao(
    categoriasCustoResult,
    categoriasProdutoResult,
    fotosResult,
    taxasResult
  );

  return (
    <div className="py-4 space-y-6">
      <h1 className="text-xl font-bold text-gray-900">Configurações</h1>

      {semConexao && <AvisoConexao />}

      <CategoriasSection categorias={(categoriasCusto ?? []) as CategoriaCusto[]} />

      <CategoriasProdutoSection categorias={(categoriasProduto ?? []) as CategoriaProduto[]} />

      <TaxasParcelamentoSection
        taxas={(taxasResult.data ?? []) as TaxaParcelamento[]}
        erroLeitura={!!taxasResult.error}
      />

      <FotosCardapioSection fotos={(fotosData ?? []) as CardapioFoto[]} />
    </div>
  );
}
