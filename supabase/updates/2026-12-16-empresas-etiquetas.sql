-- Atualização de 16/12/2026: empresas e etiquetas passam a ser geríveis
-- Corre uma vez no Supabase: SQL Editor → New query → cola isto → Run.
-- (Instalações novas não precisam disto: o schema.sql já inclui tudo.)

create table if not exists public.sources (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  name       text not null,
  position   int  not null default 0,
  archived   boolean not null default false,
  created_at timestamptz not null default now(),
  unique (user_id, name)
);

create table if not exists public.tags (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  name       text not null,
  created_at timestamptz not null default now(),
  unique (user_id, name)
);

grant select, insert, update, delete on public.sources, public.tags to authenticated;

do $$
declare t text;
begin
  foreach t in array array['sources','tags'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format('create policy "own rows" on public.%I for all to authenticated
                    using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
  end loop;
end $$;

-- Os 14 599,23 € de agosto foram uma mudança de banco, não um investimento
update public.extras
   set type = 'ajuste', description = 'Mudança de banco'
 where type = 'investimento' and amount = -14599.23 and date = '2026-08-01';
