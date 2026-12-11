-- Yap Report database. Paste into Supabase > SQL Editor and run once.
-- Stores only: who bought what, when it expires, and short fingerprints of unlocked chats.
-- No chat text is ever stored.

create table if not exists public.purchases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan text not null,
  status text not null default 'pending',       -- pending | paid | failed
  session_id text unique,
  payment_id text,
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  expires_at timestamptz                          -- only for the yearly Yap Pass
);
create index if not exists purchases_user on public.purchases(user_id);

create table if not exists public.uses (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null,                             -- recap | recap_pass | gift | poster
  fp text not null,                               -- hash of the chat, never the chat
  created_at timestamptz not null default now(),
  unique (user_id, kind, fp)
);

-- Only the server (secret key) can read or write. No policies = no access from the browser.
alter table public.purchases enable row level security;
alter table public.uses enable row level security;
revoke all on public.purchases, public.uses from anon, authenticated;

-- Your dashboard: who is paying, on which plan, until when.
-- Run "select * from public.customers" any time (SQL Editor).
create or replace view public.customers with (security_invoker = true) as
select u.email,
       u.created_at as signed_up,
       coalesce(max(p.expires_at) filter (where p.plan = 'pass' and p.status = 'paid'), null) as pass_until,
       (max(p.expires_at) filter (where p.plan = 'pass' and p.status = 'paid')) > now() as pass_active,
       array_remove(array_agg(distinct p.plan) filter (where p.status = 'paid'), null) as bought,
       coalesce(sum(1) filter (where p.status = 'paid'), 0) as payments,
       (select count(*) from public.uses x where x.user_id = u.id and x.kind = 'recap') as free_or_paid_recaps_used
from auth.users u
left join public.purchases p on p.user_id = u.id
group by u.id, u.email, u.created_at;
revoke all on public.customers from anon, authenticated;

-- Saved recaps (added Dec 2026): what a signed-in person's story cards were made from.
-- Names, numbers and emojis only. Message text is never stored: the server keeps an
-- allowed list of fields and drops everything else. One row per chat and year.
create table if not exists public.recaps (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  fp text not null,                               -- hash of the chat, never the chat
  year int not null,                              -- 0 = all time
  kind text not null,                             -- group | duo
  title text not null,
  source text not null default 'whatsapp',
  total int not null default 0,
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, fp, year)
);
create index if not exists recaps_user on public.recaps(user_id, updated_at desc);
alter table public.recaps enable row level security;
revoke all on public.recaps from anon, authenticated;
grant all on public.recaps to service_role;
