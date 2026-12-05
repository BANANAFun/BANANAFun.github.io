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

-- ===== Активность пользователей (статистика и розыгрыши). Выполните этот блок в SQL Editor один раз. =====
create table if not exists public.activity (
  id bigserial primary key,
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  kind text not null check (kind in ('visit', 'prompt_done', 'prompt_copy', 'prompt_save', 'game')),
  day date not null default ((now() at time zone 'Asia/Almaty')::date),
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists activity_day_user on public.activity (day, user_id);

alter table public.activity enable row level security;
drop policy if exists "activity insert own" on public.activity;
drop policy if exists "activity select own" on public.activity;
create policy "activity insert own" on public.activity for insert to authenticated with check (auth.uid() = user_id);
create policy "activity select own" on public.activity for select to authenticated using (auth.uid() = user_id);
grant select, insert on public.activity to authenticated;
grant usage, select on sequence public.activity_id_seq to authenticated;
revoke all on public.activity from anon;

-- Защита от накрутки: не больше 300 записей в день на пользователя, день и время ставит сервер.
create or replace function public.activity_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.day := (now() at time zone 'Asia/Almaty')::date;
  new.created_at := now();
  if (select count(*) from public.activity where user_id = new.user_id and day = new.day) >= 300 then
    raise exception 'activity limit';
  end if;
  return new;
end $$;
drop trigger if exists activity_guard on public.activity;
create trigger activity_guard before insert on public.activity for each row execute function public.activity_guard();
-- ===== Усиление безопасности (аудит). Можно выполнять повторно. =====
-- Служебные функции нельзя вызывать через API
revoke execute on function public.activity_guard() from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'rls_auto_enable') then
    execute 'revoke execute on function public.rls_auto_enable() from public, anon, authenticated';
  end if;
end $$;

-- Предел размера сохраняемых данных (защита от забивания базы)
alter table public.items drop constraint if exists items_size_limit;
alter table public.items add constraint items_size_limit check (pg_column_size(data) < 262144 and char_length(title) <= 300);
alter table public.activity drop constraint if exists activity_meta_limit;
alter table public.activity add constraint activity_meta_limit check (pg_column_size(meta) < 2048);

-- Быстрые проверки доступа: auth.uid() вычисляется один раз на запрос
drop policy if exists "own items select" on public.items;
drop policy if exists "own items insert" on public.items;
drop policy if exists "own items update" on public.items;
drop policy if exists "own items delete" on public.items;
create policy "own items select" on public.items for select to authenticated using ((select auth.uid()) = user_id);
create policy "own items insert" on public.items for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own items update" on public.items for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own items delete" on public.items for delete to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "activity insert own" on public.activity;
drop policy if exists "activity select own" on public.activity;
create policy "activity insert own" on public.activity for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "activity select own" on public.activity for select to authenticated using ((select auth.uid()) = user_id);
create index if not exists activity_user on public.activity (user_id);
