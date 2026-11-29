-- Migration 019: vitrine (bolos de pronta entrega)
-- Execute no SQL Editor do Supabase (Painéis > SQL Editor > New Query)
-- ANTES de publicar a versão do app que acompanha esta migration.
--
-- 1. pedidos.pronta_entrega: separa a venda de pronta entrega da encomenda.
--    Os pedidos que já existem continuam como encomenda (false).
-- 2. vitrine: um registro por bolo feito para pronta entrega. Ele nasce
--    "disponivel" e termina "vendido" (ligado ao pedido da venda, que traz o
--    cliente) ou "nao_vendido" (com o motivo).

alter table pedidos add column if not exists pronta_entrega boolean not null default false;

create table if not exists vitrine (
  id uuid primary key default uuid_generate_v4(),
  produto_id uuid references produtos(id) on delete set null,
  -- Cópia do produto no momento do cadastro: mudar o catálogo depois não
  -- altera o que já foi produzido.
  nome_produto text not null,
  unidade_medida text not null check (unidade_medida in ('peso_kg', 'cento', 'unidade')),
  tipo text not null default 'bolo' check (tipo in ('bolo', 'doce', 'kit')),
  quantidade numeric(10,4) not null check (quantidade > 0),
  preco_unitario numeric(10,4) not null check (preco_unitario >= 0),
  valor numeric(10,2) not null check (valor >= 0),
  data_producao date not null default current_date,
  status text not null default 'disponivel'
    check (status in ('disponivel', 'vendido', 'nao_vendido')),
  pedido_id uuid references pedidos(id) on delete set null,
  -- Dia da venda ou da baixa como não vendido.
  data_baixa date,
  motivo text check (motivo in ('descarte', 'doacao', 'consumo', 'outro')),
  observacao text,
  created_at timestamp with time zone default now(),
  -- Não vendido sempre tem motivo. (Vendido sem pedido não é barrado aqui: o
  -- app devolve o bolo para "disponivel" quando a venda é excluída ou
  -- cancelada, e uma constraint impediria apagar o pedido.)
  constraint vitrine_nao_vendido_tem_motivo check (status <> 'nao_vendido' or motivo is not null)
);

create index if not exists idx_vitrine_status on vitrine (status);
create index if not exists idx_vitrine_data_producao on vitrine (data_producao);
create index if not exists idx_vitrine_pedido on vitrine (pedido_id);

-- Mesmo regime da migration 018: RLS ligado e sem policies. O app acessa só
-- pelo servidor, com a chave de serviço.
alter table vitrine enable row level security;

notify pgrst, 'reload schema';
