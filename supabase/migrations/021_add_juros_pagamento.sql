-- Migration 021: juros do cartão parcelado
-- Execute no SQL Editor do Supabase (Painéis > SQL Editor > New Query)
-- DEPOIS da migration 020.
--
-- Os juros são pagos pelo cliente, por cima do valor do pedido. `valor` continua
-- sendo a parte que abate o pedido; o cliente paga `valor + juros`.

alter table pagamentos_pedido add column if not exists juros numeric(10,2) not null default 0;

alter table pagamentos_pedido drop constraint if exists pagamentos_juros_so_no_parcelado;
alter table pagamentos_pedido add constraint pagamentos_juros_so_no_parcelado
  check (juros = 0 or (juros > 0 and parcelas > 1));

-- Taxa de juros por número de parcelas, editada em Configurações. Nula é "ainda
-- não cadastrada"; zero é parcelamento sem juros.
create table if not exists taxas_parcelamento (
  parcelas integer primary key check (parcelas between 2 and 12),
  percentual numeric(5,2) check (percentual >= 0 and percentual <= 100)
);

-- Mesmo regime da migration 018: RLS ligado e sem policies.
alter table taxas_parcelamento enable row level security;

notify pgrst, 'reload schema';
