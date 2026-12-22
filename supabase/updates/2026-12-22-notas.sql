-- Atualização de 22/12/2026: notas (texto simples)
-- Corre uma vez no Supabase: SQL Editor → New query → cola isto → Run.
-- (Instalações novas não precisam disto: o schema.sql já inclui tudo.)

create table if not exists public.notes (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  content    text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

grant select, insert, update, delete on public.notes to authenticated;

alter table public.notes enable row level security;
drop policy if exists "own rows" on public.notes;
create policy "own rows" on public.notes for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
