-- Life Inbox — Supabase schema
-- Run this once in your Supabase project: Dashboard → SQL Editor → New query → paste → Run.

create table if not exists public.categories (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  key         text not null,
  name        text not null,
  color       text not null,
  created_at  timestamptz not null default now(),
  unique (user_id, key)
);

create table if not exists public.thoughts (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  content      text not null check (char_length(content) between 1 and 5000),
  category_id  uuid not null references public.categories (id) on delete cascade,
  topics       text[] not null default '{}',
  priority     text not null default 'media' check (priority in ('alta', 'media', 'baja')),
  due_at       timestamptz,
  done         boolean not null default false,
  created_at   timestamptz not null default now()
);

create index if not exists thoughts_user_created_idx on public.thoughts (user_id, created_at desc);
create index if not exists thoughts_category_idx on public.thoughts (category_id);

-- Explicit API grants (required when "automatic API access to new tables" is disabled).
-- Only signed-in users get access; `anon` gets nothing. RLS below limits rows to the owner.
grant usage on schema public to authenticated;
grant select, insert, update, delete on table public.categories to authenticated;
grant select, insert, update, delete on table public.thoughts   to authenticated;
revoke all on table public.categories from anon;
revoke all on table public.thoughts   from anon;

-- Row Level Security: every user only sees and edits their own mind.
alter table public.categories enable row level security;
alter table public.thoughts   enable row level security;

drop policy if exists "own categories" on public.categories;
create policy "own categories" on public.categories
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "own thoughts" on public.thoughts;
create policy "own thoughts" on public.thoughts
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.categories c where c.id = category_id and c.user_id = (select auth.uid()))
  );
