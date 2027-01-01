// App-level types used across components
export type TipoPedido = "bolo" | "doce" | "kit";
export type StatusPedido = "rascunho" | "novo" | "produzindo" | "feito" | "entregue" | "cancelado";
export type Topper = "sim" | "nao" | "brinde";
export type UnidadeMedida = "peso_kg" | "cento" | "unidade";

export interface Cliente {
  id: string;
  nome: string;
  telefone: string;
  created_at: string;
}

export interface Pedido {
  id: string;
  cliente_id: string | null;
  nome_cliente: string | null;
  drive_folder_id: string | null;
  data_entrega: string;
  tipo: TipoPedido;
  descricao: string | null;
  topper: Topper;
  status: StatusPedido;
  peso: number | null;
  quantidade: number | null;
  preco_por_kg: number | null;
  valor_calculado: number | null;
  preco_corrigido: number | null;
  valor_cobrado: number | null;
  /** Topper de brinde: valor registrado como receita, somado ao valor do pedido. */
  valor_brinde: number | null;
  hora_entrega: string | null;
  hora_retirada: string | null;
  /** Venda de bolo da vitrine (já pronto), não encomenda. */
  pronta_entrega: boolean;
  created_at: string;
}

export interface PedidoComCliente extends Pedido {
  clientes?: { nome: string; telefone: string } | null;
  /** Valor do topper encomendado, quando a busca traz a ficha junto. */
  toppers_pedido?: { valor: number; solicitado?: boolean; recebido?: boolean } | null;
  /**
   * Itens lançados, quando a busca traz os itens junto — o valor sempre; o que
   * é e quanto, quando a tela precisa mostrar o que vai ser produzido.
   */
  itens_pedido?:
    | {
        valor_total: number;
        valor_real?: number | null;
        nome_produto?: string;
        quantidade?: number;
        unidade_medida?: UnidadeMedida;
      }[]
    | null;
}

/**
 * Recorte de pedido que o calendário do dashboard usa: só o que a grade precisa
 * para contar os pedidos do dia e listá-los, sem trazer a linha inteira de
 * todos os pedidos do histórico.
 */
export interface PedidoCalendario {
  id: string;
  data_entrega: string;
  status: StatusPedido;
  tipo: TipoPedido;
  hora_entrega: string | null;
  hora_retirada: string | null;
  nome_cliente: string | null;
  clientes?: { nome: string } | null;
}

export interface ImagemPedido {
  id: string;
  pedido_id: string;
  file_id: string;
  url: string;
  nome_arquivo: string;
  created_at: string;
}

export interface TopperPedido {
  id: string;
  pedido_id: string;
  fornecedor: string | null;
  valor: number;
  frete: number;
  solicitado: boolean;
  recebido: boolean;
  pago_fornecedor: boolean;
  data_pagamento: string | null;
  observacoes: string | null;
  created_at: string;
}

/** Juros (%) cobrados do cliente conforme o número de parcelas. */
export interface TaxaParcelamento {
  parcelas: number;
  /** null = ainda não cadastrada; 0 = sem juros. */
  percentual: number | null;
}

export type FormaPagamento = "pix" | "dinheiro" | "cartao";

/** Um pagamento recebido do cliente. O pedido pode ter vários. */
export interface PagamentoPedido {
  id: string;
  pedido_id: string;
  forma: FormaPagamento;
  /** Só passa de 1 no cartão; 1 é à vista. */
  parcelas: number;
  /** Parte que abate o pedido, sem os juros. */
  valor: number;
  /** Juros do parcelamento, pagos pelo cliente por cima do valor. Ausente sem a migration 021. */
  juros?: number;
  data: string;
  created_at: string;
}

/**
 * Em que ponto do caminho o topper encomendado está: ainda não foi pedido ao
 * fornecedor, já foi pedido e está a caminho, ou já chegou em mãos.
 *
 * `solicitado` e `recebido` são dois booleanos no banco, mas uma coisa só para
 * quem usa a tela — derivar a etapa a partir deles evita que a tela trate como
 * pendente um topper que chegou sem ninguém ter marcado a solicitação.
 */
export type EtapaTopper = "pendente" | "solicitado" | "recebido";

export function etapaDoTopper(
  topper?: { solicitado?: boolean | null; recebido?: boolean | null } | null
): EtapaTopper {
  if (topper?.recebido) return "recebido";
  if (topper?.solicitado) return "solicitado";
  return "pendente";
}

export interface TopperPedidoComPedido extends TopperPedido {
  pedidos: {
    id: string;
    nome_cliente: string | null;
    data_entrega: string;
    topper: string;
    status: string;
    clientes: { nome: string; telefone: string } | null;
  };
}

export interface PedidoComTopper extends Pedido {
  clientes?: { nome: string; telefone: string } | null;
  toppers_pedido?: TopperPedido | null;
}

export interface Produto {
  id: string;
  nome: string;
  descricao: string | null;
  unidade_medida: UnidadeMedida;
  preco_padrao: number;
  ativo: boolean;
  categoria_id: string | null;
  created_at: string;
}

export interface ProdutoComCategoria extends Produto {
  categorias_produto?: { nome: string; ordem: number } | null;
}

export interface CategoriaProduto {
  id: string;
  nome: string;
  ordem: number;
  ativo: boolean;
  created_at: string;
}

export interface CardapioFoto {
  id: string;
  url: string;
  storage_path: string;
  legenda: string | null;
  ordem: number;
  ativo: boolean;
  created_at: string;
}

export interface ItemPedido {
  id: string;
  pedido_id: string;
  produto_id: string | null;
  nome_produto: string;
  unidade_medida: UnidadeMedida;
  preco_unitario: number;
  quantidade: number;
  valor_total: number;
  /**
   * Apuração do item no "Feito": peso/quantidade que realmente saiu, preço
   * praticado e valor do item. Ficam separados do que foi combinado na venda
   * (`quantidade`, `preco_unitario`, `valor_total`) porque é a quantidade
   * combinada que serve de referência para a regra dos 300g. `null` enquanto o
   * item não foi precificado.
   */
  quantidade_real: number | null;
  preco_real: number | null;
  valor_real: number | null;
  created_at: string;
}

export type StatusVitrine = "disponivel" | "vendido" | "nao_vendido";
export type MotivoNaoVendido = "descarte" | "doacao" | "consumo" | "outro";

/** Bolo feito para pronta entrega — um registro por bolo. */
export interface ItemVitrine {
  id: string;
  produto_id: string | null;
  nome_produto: string;
  unidade_medida: UnidadeMedida;
  tipo: TipoPedido;
  quantidade: number;
  preco_unitario: number;
  valor: number;
  data_producao: string;
  status: StatusVitrine;
  /** Pedido da venda — é por ele que se sabe quem comprou. */
  pedido_id: string | null;
  data_baixa: string | null;
  motivo: MotivoNaoVendido | null;
  observacao: string | null;
  created_at: string;
}

export interface ItemVitrineComPedido extends ItemVitrine {
  pedidos?: {
    id: string;
    status: StatusPedido;
    valor_cobrado: number | null;
    clientes: { nome: string } | null;
  } | null;
}

export const STATUS_VITRINE_LABELS: Record<StatusVitrine, string> = {
  disponivel: "Disponível",
  vendido: "Vendido",
  nao_vendido: "Não vendido",
};

export const MOTIVO_LABELS: Record<MotivoNaoVendido, string> = {
  descarte: "Descarte",
  doacao: "Doação",
  consumo: "Consumo próprio",
  outro: "Outro",
};

export interface CategoriaCusto {
  id: string;
  nome: string;
  created_at: string;
}

export interface Custo {
  id: string;
  descricao: string;
  valor: number;
  data: string;
  categoria_id: string | null;
  created_at: string;
}

export interface CustoComCategoria extends Custo {
  categorias_custo?: { nome: string } | null;
}

// Database type matching Supabase codegen output exactly.
// Row/Insert/Update use plain string for DB enum columns (tipo, topper, status)
// to avoid assignability issues with union types vs Record<string, unknown>.
export type Database = {
  public: {
    Tables: {
      clientes: {
        Row: {
          id: string
          nome: string
          telefone: string
          created_at: string
        }
        Insert: {
          id?: string
          nome: string
          telefone: string
          created_at?: string
        }
        Update: {
          id?: string
          nome?: string
          telefone?: string
          created_at?: string
        }
        Relationships: []
      }
      pedidos: {
        Row: {
          id: string
          cliente_id: string | null
          nome_cliente: string | null
          drive_folder_id: string | null
          data_entrega: string
          tipo: string
          descricao: string | null
          topper: string
          status: string
          peso: number | null
          quantidade: number | null
          preco_por_kg: number | null
          valor_calculado: number | null
          preco_corrigido: number | null
          valor_cobrado: number | null
          valor_brinde: number | null
          hora_entrega: string | null
          hora_retirada: string | null
          pronta_entrega: boolean
          created_at: string
        }
        Insert: {
          id?: string
          cliente_id?: string | null
          nome_cliente?: string | null
          drive_folder_id?: string | null
          data_entrega: string
          tipo: string
          descricao?: string | null
          topper?: string
          status?: string
          peso?: number | null
          quantidade?: number | null
          preco_por_kg?: number | null
          valor_calculado?: number | null
          preco_corrigido?: number | null
          valor_cobrado?: number | null
          valor_brinde?: number | null
          hora_entrega?: string | null
          hora_retirada?: string | null
          pronta_entrega?: boolean
          created_at?: string
        }
        Update: {
          id?: string
          cliente_id?: string | null
          nome_cliente?: string | null
          drive_folder_id?: string | null
          data_entrega?: string
          tipo?: string
          descricao?: string | null
          topper?: string
          status?: string
          peso?: number | null
          quantidade?: number | null
          preco_por_kg?: number | null
          valor_calculado?: number | null
          preco_corrigido?: number | null
          valor_cobrado?: number | null
          valor_brinde?: number | null
          hora_entrega?: string | null
          hora_retirada?: string | null
          pronta_entrega?: boolean
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pedidos_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          }
        ]
      }
      imagens_pedido: {
        Row: {
          id: string
          pedido_id: string
          file_id: string
          url: string
          nome_arquivo: string
          created_at: string
        }
        Insert: {
          id?: string
          pedido_id: string
          file_id: string
          url: string
          nome_arquivo: string
          created_at?: string
        }
        Update: {
          id?: string
          pedido_id?: string
          file_id?: string
          url?: string
          nome_arquivo?: string
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "imagens_pedido_pedido_id_fkey"
            columns: ["pedido_id"]
            isOneToOne: false
            referencedRelation: "pedidos"
            referencedColumns: ["id"]
          }
        ]
      }
      toppers_pedido: {
        Row: {
          id: string
          pedido_id: string
          fornecedor: string | null
          valor: number
          frete: number
          solicitado: boolean
          recebido: boolean
          pago_fornecedor: boolean
          data_pagamento: string | null
          observacoes: string | null
          created_at: string
        }
        Insert: {
          id?: string
          pedido_id: string
          fornecedor?: string | null
          valor?: number
          frete?: number
          solicitado?: boolean
          recebido?: boolean
          pago_fornecedor?: boolean
          data_pagamento?: string | null
          observacoes?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          pedido_id?: string
          fornecedor?: string | null
          valor?: number
          frete?: number
          solicitado?: boolean
          recebido?: boolean
          pago_fornecedor?: boolean
          data_pagamento?: string | null
          observacoes?: string | null
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "toppers_pedido_pedido_id_fkey"
            columns: ["pedido_id"]
            isOneToOne: true
            referencedRelation: "pedidos"
            referencedColumns: ["id"]
          }
        ]
      }
      pagamentos_pedido: {
        Row: {
          id: string
          pedido_id: string
          forma: string
          parcelas: number
          valor: number
          juros: number
          data: string
          created_at: string
        }
        Insert: {
          id?: string
          pedido_id: string
          forma: string
          parcelas?: number
          valor: number
          juros?: number
          data?: string
          created_at?: string
        }
        Update: {
          id?: string
          pedido_id?: string
          forma?: string
          parcelas?: number
          valor?: number
          juros?: number
          data?: string
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pagamentos_pedido_pedido_id_fkey"
            columns: ["pedido_id"]
            isOneToOne: false
            referencedRelation: "pedidos"
            referencedColumns: ["id"]
          }
        ]
      }
      categorias_produto: {
        Row: {
          id: string
          nome: string
          ordem: number
          ativo: boolean
          created_at: string
        }
        Insert: {
          id?: string
          nome: string
          ordem?: number
          ativo?: boolean
          created_at?: string
        }
        Update: {
          id?: string
          nome?: string
          ordem?: number
          ativo?: boolean
          created_at?: string
        }
        Relationships: []
      }
      produtos: {
        Row: {
          id: string
          nome: string
          descricao: string | null
          unidade_medida: string
          preco_padrao: number
          ativo: boolean
          categoria_id: string | null
          created_at: string
        }
        Insert: {
          id?: string
          nome: string
          descricao?: string | null
          unidade_medida: string
          preco_padrao?: number
          ativo?: boolean
          categoria_id?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          nome?: string
          descricao?: string | null
          unidade_medida?: string
          preco_padrao?: number
          ativo?: boolean
          categoria_id?: string | null
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "produtos_categoria_id_fkey"
            columns: ["categoria_id"]
            isOneToOne: false
            referencedRelation: "categorias_produto"
            referencedColumns: ["id"]
          }
        ]
      }
      itens_pedido: {
        Row: {
          id: string
          pedido_id: string
          produto_id: string | null
          nome_produto: string
          unidade_medida: string
          preco_unitario: number
          quantidade: number
          valor_total: number
          quantidade_real?: number | null
          preco_real?: number | null
          valor_real?: number | null
          created_at: string
        }
        Insert: {
          id?: string
          pedido_id: string
          produto_id?: string | null
          nome_produto: string
          unidade_medida: string
          preco_unitario: number
          quantidade: number
          valor_total: number
          quantidade_real?: number | null
          preco_real?: number | null
          valor_real?: number | null
          created_at?: string
        }
        Update: {
          id?: string
          pedido_id?: string
          produto_id?: string | null
          nome_produto?: string
          unidade_medida?: string
          preco_unitario?: number
          quantidade?: number
          valor_total?: number
          quantidade_real?: number | null
          preco_real?: number | null
          valor_real?: number | null
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "itens_pedido_pedido_id_fkey"
            columns: ["pedido_id"]
            isOneToOne: false
            referencedRelation: "pedidos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "itens_pedido_produto_id_fkey"
            columns: ["produto_id"]
            isOneToOne: false
            referencedRelation: "produtos"
            referencedColumns: ["id"]
          }
        ]
      }
      vitrine: {
        Row: {
          id: string
          produto_id: string | null
          nome_produto: string
          unidade_medida: string
          tipo: string
          quantidade: number
          preco_unitario: number
          valor: number
          data_producao: string
          status: string
          pedido_id: string | null
          data_baixa: string | null
          motivo: string | null
          observacao: string | null
          created_at: string
        }
        Insert: {
          id?: string
          produto_id?: string | null
          nome_produto: string
          unidade_medida: string
          tipo?: string
          quantidade: number
          preco_unitario: number
          valor: number
          data_producao?: string
          status?: string
          pedido_id?: string | null
          data_baixa?: string | null
          motivo?: string | null
          observacao?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          produto_id?: string | null
          nome_produto?: string
          unidade_medida?: string
          tipo?: string
          quantidade?: number
          preco_unitario?: number
          valor?: number
          data_producao?: string
          status?: string
          pedido_id?: string | null
          data_baixa?: string | null
          motivo?: string | null
          observacao?: string | null
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "vitrine_produto_id_fkey"
            columns: ["produto_id"]
            isOneToOne: false
            referencedRelation: "produtos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vitrine_pedido_id_fkey"
            columns: ["pedido_id"]
            isOneToOne: false
            referencedRelation: "pedidos"
            referencedColumns: ["id"]
          }
        ]
      }
      cardapio_config: {
        Row: {
          id: string
          background_url: string | null
          background_type: string
          opacity: number
          titulo: string
          subtitulo: string | null
          cor_texto: string
          cor_titulo: string
          cor_descricao: string
          cor_preco: string
          alinhamento: string
          observacoes: string | null
          font_family: string
          layout_type: string
          overlay_anchor: string
          position_x: number
          position_y: number
          panel_opacity: number
          panel_color: string
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          background_url?: string | null
          background_type?: string
          opacity?: number
          titulo?: string
          subtitulo?: string | null
          cor_texto?: string
          cor_titulo?: string
          cor_descricao?: string
          cor_preco?: string
          alinhamento?: string
          observacoes?: string | null
          font_family?: string
          layout_type?: string
          overlay_anchor?: string
          position_x?: number
          position_y?: number
          panel_opacity?: number
          panel_color?: string
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          background_url?: string | null
          background_type?: string
          opacity?: number
          titulo?: string
          subtitulo?: string | null
          cor_texto?: string
          cor_titulo?: string
          cor_descricao?: string
          cor_preco?: string
          alinhamento?: string
          observacoes?: string | null
          font_family?: string
          layout_type?: string
          overlay_anchor?: string
          position_x?: number
          position_y?: number
          panel_opacity?: number
          panel_color?: string
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      cardapio_fotos: {
        Row: {
          id: string
          url: string
          storage_path: string
          legenda: string | null
          ordem: number
          ativo: boolean
          created_at: string
        }
        Insert: {
          id?: string
          url: string
          storage_path: string
          legenda?: string | null
          ordem?: number
          ativo?: boolean
          created_at?: string
        }
        Update: {
          id?: string
          url?: string
          storage_path?: string
          legenda?: string | null
          ordem?: number
          ativo?: boolean
          created_at?: string
        }
        Relationships: []
      }
      cardapio_acessos: {
        Row: {
          id: number
          created_at: string
        }
        Insert: {
          id?: number
          created_at?: string
        }
        Update: {
          id?: number
          created_at?: string
        }
        Relationships: []
      }
      taxas_parcelamento: {
        Row: {
          parcelas: number
          percentual: number | null
        }
        Insert: {
          parcelas: number
          percentual?: number | null
        }
        Update: {
          parcelas?: number
          percentual?: number | null
        }
        Relationships: []
      }
      categorias_custo: {
        Row: {
          id: string
          nome: string
          created_at: string
        }
        Insert: {
          id?: string
          nome: string
          created_at?: string
        }
        Update: {
          id?: string
          nome?: string
          created_at?: string
        }
        Relationships: []
      }
      custos: {
        Row: {
          id: string
          descricao: string
          valor: number
          data: string
          categoria_id: string | null
          created_at: string
        }
        Insert: {
          id?: string
          descricao: string
          valor: number
          data?: string
          categoria_id?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          descricao?: string
          valor?: number
          data?: string
          categoria_id?: string | null
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "custos_categoria_id_fkey"
            columns: ["categoria_id"]
            isOneToOne: false
            referencedRelation: "categorias_custo"
            referencedColumns: ["id"]
          }
        ]
      }
    }
    Views: {
      cardapio_acessos_por_dia: {
        Row: {
          dia: string
          total: number
        }
        Relationships: []
      }
    }
    Functions: {
      verificar_login: {
        Args: { p_login: string; p_senha: string }
        Returns: string | null
      }
      entrar_login: {
        Args: { p_login: string; p_senha: string; p_ip: string | null }
        Returns: { bloqueado: boolean; login?: string; versao?: number }
      }
      sessao_valida: {
        Args: { p_login: string; p_versao: number }
        Returns: boolean
      }
      registrar_acesso_cardapio: {
        Args: { p_ip: string | null }
        Returns: undefined
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

export const STATUS_LABELS: Record<StatusPedido, string> = {
  rascunho: "Rascunho",
  novo: "Novo",
  produzindo: "Produzindo",
  feito: "Feito",
  entregue: "Entregue",
  cancelado: "Cancelado",
};

export const STATUS_FLOW: Record<StatusPedido, StatusPedido | null> = {
  rascunho: "novo",
  novo: "produzindo",
  produzindo: "feito",
  feito: "entregue",
  entregue: null,
  cancelado: null,
};

export const STATUS_COLORS: Record<StatusPedido, string> = {
  rascunho: "bg-amber-100 text-amber-800",
  novo: "bg-blue-100 text-blue-800",
  produzindo: "bg-yellow-100 text-yellow-800",
  feito: "bg-green-100 text-green-800",
  entregue: "bg-gray-100 text-gray-600",
  cancelado: "bg-red-100 text-red-700",
};

export const TIPO_LABELS: Record<TipoPedido, string> = {
  bolo: "Bolo",
  doce: "Doce",
  kit: "Kit",
};

export const TOPPER_LABELS: Record<Topper, string> = {
  sim: "Sim",
  nao: "Não",
  brinde: "Brinde",
};

export const UNIDADE_LABELS: Record<UnidadeMedida, string> = {
  peso_kg: "Peso (Kg)",
  cento: "Cento",
  unidade: "Unidade",
};
