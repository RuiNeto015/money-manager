-- Money App — esquema da base de dados (Supabase / Postgres)
-- Cola tudo isto no Supabase: SQL Editor → New query → Run.

create table if not exists public.categories (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  name       text not null,
  position   int  not null default 0,
  archived   boolean not null default false,
  created_at timestamptz not null default now(),
  unique (user_id, name)
);

-- Empresas / origens de rendimento (cada utilizador tem as suas)
create table if not exists public.sources (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  name       text not null,
  position   int  not null default 0,
  archived   boolean not null default false,
  created_at timestamptz not null default now(),
  unique (user_id, name)
);

-- Etiquetas (ex.: Natal, Paris), usadas em movimentos e em à parte
create table if not exists public.tags (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  name       text not null,
  created_at timestamptz not null default now(),
  unique (user_id, name)
);

-- Notas em texto simples (a primeira linha serve de título)
create table if not exists public.notes (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  content    text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Um registo por mês, só quando é preciso fixar o saldo inicial à mão
create table if not exists public.months (
  user_id          uuid not null default auth.uid() references auth.users on delete cascade,
  year             int  not null,
  month            int  not null check (month between 1 and 12),
  opening_override numeric(12,2),
  notes            text,
  primary key (user_id, year, month)
);

-- Rendimentos do mês (source = nome da empresa/origem)
create table if not exists public.incomes (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  year       int  not null,
  month      int  not null check (month between 1 and 12),
  source     text not null,
  amount     numeric(12,2) not null,
  expr       text,
  created_at timestamptz not null default now()
);

-- Gastos e recebimentos da tabela principal
create table if not exists public.transactions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  date        date not null,
  description text not null,
  category    text not null,
  amount      numeric(12,2) not null,          -- negativo = gasto, positivo = entrada
  expr        text,                            -- ex.: "-36.2+24.6"
  kind        text not null default 'variavel' check (kind in ('fixo','variavel')),
  tags        text[] not null default '{}',    -- nomes de etiquetas, ex.: {Natal}
  created_at  timestamptz not null default now()
);
create index if not exists transactions_user_date on public.transactions (user_id, date);

-- Movimentos à parte: mexem no saldo, mas não contam como gastos
--   divida       → alguém me deve (sai agora, volta quando for paga: settled_date)
--   investimento → dinheiro que vai para investimentos
--   recebido     → prendas, apostas, reembolsos
--   grupo        → gasto à parte, que não conta no mês (ex.: viagem)
--   ajuste       → dinheiro vivo, taxas, transferências entre contas
-- group_name guarda a etiqueta (opcional) do movimento à parte
create table if not exists public.extras (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users on delete cascade,
  date         date not null,
  type         text not null check (type in ('divida','investimento','recebido','grupo','ajuste')),
  description  text not null,
  amount       numeric(12,2) not null,
  expr         text,
  group_name   text,
  settled_date date,
  created_at   timestamptz not null default now()
);
create index if not exists extras_user_date on public.extras (user_id, date);

-- Acesso pela API (necessário se o projeto foi criado sem "Grant API access to new tables automatically")
grant usage on schema public to authenticated;
grant select, insert, update, delete on
  public.categories, public.sources, public.tags, public.notes, public.months, public.incomes, public.transactions, public.extras
  to authenticated;

-- Segurança: cada utilizador só vê e altera os seus próprios dados
do $$
declare t text;
begin
  foreach t in array array['categories','sources','tags','notes','months','incomes','transactions','extras'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format('create policy "own rows" on public.%I for all to authenticated
                    using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
  end loop;
end $$;
