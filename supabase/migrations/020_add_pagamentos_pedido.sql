-- Migration 020: pagamentos do pedido
-- Execute no SQL Editor do Supabase (Painéis > SQL Editor > New Query)
-- Pode rodar antes ou depois de publicar o app: sem ela o resto das telas
-- funciona normalmente e só o bloco de pagamento avisa que falta a migration.
--
-- Um registro por pagamento recebido. O pedido aceita vários (sinal no Pix e o
-- restante no cartão, por exemplo). Parcelas só existem no cartão: 1 é à vista.

create table if not exists pagamentos_pedido (
  id uuid primary key default gen_random_uuid(),
  pedido_id uuid not null references pedidos(id) on delete cascade,
  forma text not null check (forma in ('pix', 'dinheiro', 'cartao')),
  parcelas integer not null default 1 check (parcelas between 1 and 12),
  valor numeric(10,2) not null check (valor > 0),
  data date not null default current_date,
  created_at timestamp with time zone not null default now(),
  constraint pagamentos_parcelas_so_no_cartao check (forma = 'cartao' or parcelas = 1)
);

create index if not exists idx_pagamentos_pedido_id on pagamentos_pedido (pedido_id);

-- Mesmo regime da migration 018: RLS ligado e sem policies. O app acessa só
-- pelo servidor, com a chave de serviço.
alter table pagamentos_pedido enable row level security;

notify pgrst, 'reload schema';
