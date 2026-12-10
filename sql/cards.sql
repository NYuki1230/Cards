-- Cards のカード(cards)。Books・Cinema・Wardrobe と同じ Supabase プロジェクトに足す。
-- Supabase の SQL Editor で実行する。実行したら、このファイルを「実行済みの控え」として残す。
create table public.cards (
  id         text primary key default gen_random_uuid()::text,
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name       text not null,
  card_no    text not null default '',
  set_name   text not null,
  type       text not null check (type in ('Event', 'DON')),
  rarity     text not null default '',
  status     text not null check (status in ('Owned', 'Wanted')),
  priority   text not null default 'Medium' check (priority in ('High', 'Medium', 'Low')),
  memo       text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index cards_user_id_idx on public.cards (user_id);

-- 権限: ログインした人(authenticated)だけに許す。新しい表には、権限が自動では付かない。
-- これを忘れると「permission denied」になる。
grant select, insert, update, delete on public.cards to authenticated;

-- ルール(Row Level Security): ログインした本人の行だけ読み書きできる
alter table public.cards enable row level security;

create policy "own rows: select" on public.cards
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "own rows: insert" on public.cards
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "own rows: update" on public.cards
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "own rows: delete" on public.cards
  for delete to authenticated
  using ((select auth.uid()) = user_id);
