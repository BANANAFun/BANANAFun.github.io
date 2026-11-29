-- Таблица для сохранённых промптов и презентаций. Выполните в Supabase: SQL Editor → New query → Run.
create table if not exists public.items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  kind text not null check (kind in ('prompt', 'presentation')),
  title text not null default '',
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists items_user_updated on public.items (user_id, updated_at desc);

-- Каждый видит и меняет только свои записи.
alter table public.items enable row level security;
drop policy if exists "own items select" on public.items;
drop policy if exists "own items insert" on public.items;
drop policy if exists "own items update" on public.items;
drop policy if exists "own items delete" on public.items;
create policy "own items select" on public.items for select using (auth.uid() = user_id);
create policy "own items insert" on public.items for insert with check (auth.uid() = user_id);
create policy "own items update" on public.items for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own items delete" on public.items for delete using (auth.uid() = user_id);

-- Доступ к таблице через API для вошедших пользователей (RLS выше пускает каждого только к своим записям).
grant select, insert, update, delete on public.items to authenticated;
revoke all on public.items from anon;
