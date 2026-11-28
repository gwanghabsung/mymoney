-- 가계부 v1 스키마
-- Supabase 대시보드 > SQL Editor 에 통째로 붙여 넣고 실행하세요. (여러 번 실행해도 안전하지 않으니 한 번만)
-- 모든 표는 user_id 로 내 것만 읽고 쓰게 RLS 를 켭니다.


-- ───────── 자산 ─────────
create table public.asset_groups (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null,
  icon text not null default 'landmark',
  color text not null default '#4d7fa8',
  sort int not null default 0,
  created_at timestamptz not null default now()
);

create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  group_id uuid not null references public.asset_groups on delete cascade,
  name text not null,
  memo text,
  opening_balance bigint not null default 0,
  maturity_on date,
  sort int not null default 0,
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);

-- ───────── 카테고리 (parent_id 로 세부 카테고리 한 단계) ─────────
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  kind text not null check (kind in ('expense','income')),
  parent_id uuid references public.categories on delete cascade,
  name text not null,
  icon text not null default 'ellipsis',
  color text not null default '#6b7688',
  is_fixed boolean not null default false,
  sort int not null default 0,
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);
create index categories_user_idx on public.categories (user_id, kind, sort);

-- ───────── 기록 ─────────
create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  kind text not null check (kind in ('expense','income','transfer')),
  amount bigint not null check (amount > 0),
  occurred_at timestamptz not null default now(),
  category_id uuid references public.categories on delete set null,   -- 세부를 고르면 세부 id, 아니면 큰 카테고리 id
  account_id uuid references public.accounts on delete set null,      -- 지출·수입 계좌, 이체는 보내는 계좌
  to_account_id uuid references public.accounts on delete set null,   -- 이체 받는 계좌
  memo text,
  source text not null default 'manual' check (source in ('manual','sms','paste','recurring','dividend')),
  ticker text,
  created_at timestamptz not null default now(),
  check (kind <> 'transfer' or (account_id is not null and to_account_id is not null and account_id <> to_account_id))
);
create index transactions_user_time_idx on public.transactions (user_id, occurred_at desc);
create index transactions_category_idx on public.transactions (category_id);

-- ───────── 예산 (category_id 가 null 이면 전체 예산) ─────────
create table public.budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  month text not null check (month ~ '^\d{4}-\d{2}$'),
  category_id uuid references public.categories on delete cascade,
  amount bigint not null check (amount >= 0),
  unique nulls not distinct (user_id, month, category_id)
);

-- ───────── 다음 단계에서 쓰는 표 (미리 만들어 둠) ─────────
create table public.recurring_rules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  kind text not null check (kind in ('expense','income','transfer')),
  amount bigint not null check (amount > 0),
  category_id uuid references public.categories on delete set null,
  account_id uuid references public.accounts on delete set null,
  to_account_id uuid references public.accounts on delete set null,
  day_of_month int not null check (day_of_month between 1 and 31),
  mode text not null default 'auto' check (mode in ('auto','confirm')),
  memo text,
  active boolean not null default true,
  last_run_on date,
  created_at timestamptz not null default now()
);

create table public.inbox_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  source text not null check (source in ('sms','paste','recurring','dividend')),
  raw_text text,
  parsed jsonb not null default '{}'::jsonb,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now()
);

create table public.dividend_goal (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  target_monthly bigint not null default 200000,
  target_date date not null default '2030-12-01',
  yield_mode text not null default 'manual' check (yield_mode in ('manual','trailing')),
  yield_pct numeric(5,2) not null default 4.0
);

create table public.push_subs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);

create table public.alert_log (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  month text not null,
  category_id uuid references public.categories on delete cascade,
  threshold int not null check (threshold in (50,75,90)),
  sent_at timestamptz not null default now(),
  unique nulls not distinct (user_id, month, category_id, threshold)
);

create table public.settings (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  budget_alerts boolean not null default true,
  thresholds int[] not null default '{50,75,90}',
  nightly_reminder boolean not null default true,
  reminder_hour int not null default 21 check (reminder_hour between 0 and 23),
  dividend_alert boolean not null default true,
  inbox_alert boolean not null default false,
  webhook_token text not null default replace(gen_random_uuid()::text, '-', '')
);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  month text not null,
  grade text not null,
  input jsonb not null,
  output jsonb not null,
  model text not null,
  rewrite_count int not null default 0,
  created_at timestamptz not null default now(),
  unique (user_id, month)
);

create table public.report_promises (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  month text not null,
  text text not null,
  category_id uuid references public.categories on delete set null,
  kind text not null,
  "limit" numeric,
  result text check (result in ('지켰어요','못 지켰어요'))
);

-- ───────── 권한: 로그인한 사용자만 (어떤 행인지는 아래 RLS 가 정함) ─────────
-- 새 프로젝트는 표 권한을 자동으로 주지 않아서 직접 준다. anon 에게는 주지 않는다.
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;

-- ───────── RLS: 내 행만 ─────────
do $$
declare t text;
begin
  foreach t in array array['asset_groups','accounts','categories','transactions','budgets','recurring_rules',
                           'inbox_items','dividend_goal','push_subs','alert_log','settings','reports','report_promises']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "own rows" on public.%I for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
  end loop;
end $$;

-- ───────── 집계 함수 (RLS 를 그대로 따름: security invoker) ─────────

-- 기간 안의 달별·카테고리별 합계. 세부 카테고리는 큰 카테고리로 올려서 parent_category_id 에 함께 줌.
create or replace function public.category_month_totals(p_from date, p_to date)
returns table (month text, kind text, category_id uuid, parent_category_id uuid, total bigint, cnt int)
language sql stable security invoker set search_path = public as $$
  select to_char(t.occurred_at at time zone 'Asia/Seoul', 'YYYY-MM') as month,
         t.kind,
         t.category_id,
         coalesce(c.parent_id, c.id) as parent_category_id,
         sum(t.amount)::bigint as total,
         count(*)::int as cnt
  from public.transactions t
  left join public.categories c on c.id = t.category_id
  where t.kind in ('expense','income')
    and (t.occurred_at at time zone 'Asia/Seoul')::date >= p_from
    and (t.occurred_at at time zone 'Asia/Seoul')::date < p_to
  group by 1, 2, 3, 4
$$;

-- 계좌 잔액 = 시작 금액 + 수입 + 받은 이체 - 지출 - 보낸 이체
create or replace function public.account_balances()
returns table (account_id uuid, balance bigint)
language sql stable security invoker set search_path = public as $$
  select a.id,
         (a.opening_balance
          + coalesce(sum(case when t.kind = 'income' and t.account_id = a.id then t.amount end), 0)
          + coalesce(sum(case when t.kind = 'transfer' and t.to_account_id = a.id then t.amount end), 0)
          - coalesce(sum(case when t.kind = 'expense' and t.account_id = a.id then t.amount end), 0)
          - coalesce(sum(case when t.kind = 'transfer' and t.account_id = a.id then t.amount end), 0))::bigint
  from public.accounts a
  left join public.transactions t on t.account_id = a.id or t.to_account_id = a.id
  group by a.id, a.opening_balance
$$;

-- 처음 로그인했을 때 기본 카테고리·자산 그룹을 한 번만 만듦
create or replace function public.seed_my_defaults()
returns void
language plpgsql security invoker set search_path = public as $$
declare
  food uuid; salary uuid; bank uuid; cash uuid;
begin
  if exists (select 1 from public.categories where user_id = auth.uid()) then
    return;
  end if;

  insert into public.categories (kind, name, icon, color, is_fixed, sort) values
    ('expense','월세','house','#3b5b8c',true,1),
    ('expense','관리비','building-2','#5a6f8f',false,2),
    ('expense','통신','smartphone','#4d7fa8',true,3),
    ('expense','카페','coffee','#8a6040',false,5),
    ('expense','생활용품','shopping-basket','#3f8f6a',false,6),
    ('expense','교통','bus','#3c7fbf',false,7),
    ('expense','구독','repeat','#7a5fb0',true,8),
    ('expense','의료','pill','#c8323a',false,9),
    ('expense','기타','ellipsis','#6b7688',false,99),
    ('income','배당금','coins','#9a6a12',false,2),
    ('income','중고거래','package','#3f8f6a',false,3),
    ('income','기타 수입','ellipsis','#6b7688',false,99);

  insert into public.categories (kind, name, icon, color, sort)
    values ('expense','식비','utensils','#c2703d',4) returning id into food;
  insert into public.categories (kind, parent_id, name, icon, color, sort) values
    ('expense',food,'외식','utensils','#c2703d',1),
    ('expense',food,'식료품','utensils','#c2703d',2),
    ('expense',food,'간식','utensils','#c2703d',3),
    ('expense',food,'배달음식','utensils','#c2703d',4),
    ('expense',food,'음료','utensils','#c2703d',5);

  insert into public.categories (kind, name, icon, color, sort)
    values ('income','급여','wallet','#087a54',1) returning id into salary;
  insert into public.categories (kind, parent_id, name, icon, color, sort) values
    ('income',salary,'월급','wallet','#087a54',1),
    ('income',salary,'상여','wallet','#087a54',2);

  insert into public.asset_groups (name, icon, color, sort) values ('통장','landmark','#4d7fa8',1) returning id into bank;
  insert into public.asset_groups (name, icon, color, sort) values ('현금','banknote','#3f8f6a',2) returning id into cash;
  insert into public.asset_groups (name, icon, color, sort) values
    ('적금','piggy-bank','#c2703d',3),
    ('주식','trending-up','#9a6a12',4),
    ('채권','scroll-text','#7a5fb0',5);
  insert into public.accounts (group_id, name, memo, sort) values
    (bank,'생활비 통장','체크카드 연결',1),
    (cash,'지갑',null,1);

  insert into public.settings default values on conflict do nothing;
  insert into public.dividend_goal default values on conflict do nothing;
end $$;

grant execute on function public.category_month_totals(date, date) to authenticated;
grant execute on function public.account_balances() to authenticated;
grant execute on function public.seed_my_defaults() to authenticated;
