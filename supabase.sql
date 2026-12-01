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

-- ===== Аватарки (Supabase Storage). Выполните этот блок в SQL Editor один раз. =====
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 1048576, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists "avatars public read" on storage.objects;
drop policy if exists "avatars insert own" on storage.objects;
drop policy if exists "avatars update own" on storage.objects;
drop policy if exists "avatars delete own" on storage.objects;
create policy "avatars public read" on storage.objects for select using (bucket_id = 'avatars');
create policy "avatars insert own" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "avatars update own" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "avatars delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
