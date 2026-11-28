-- 0007: 만기 실제 이자·기준금리 비교, 주식 종목별 기록. 0006 다음에 실행하세요.

-- ───────── 상품 만기: 실제로 받은 이자와 그때의 원금 ─────────
-- closed_amount(실제로 받은 돈)만으로는 원금과 이자를 가를 수 없어서 따로 적는다.
alter table public.accounts add column if not exists closed_principal bigint;  -- 그 상품에 실제로 넣은 돈 모두
alter table public.accounts add column if not exists closed_interest bigint;   -- 실제로 손에 들어온 이자 (세금 뗀 뒤)

-- ───────── 비교 기준: 한국 기준금리 ─────────
-- 바뀌면 화면에서 고칠 수 있게 설정에 둔다. 2026년 11월 기준 3.25%.
alter table public.settings add column if not exists base_rate_pct numeric(5, 2) not null default 3.25;
-- 달러 종목을 원으로 바꿔 보여 줄 때 쓰는 환율
alter table public.settings add column if not exists usd_krw numeric(10, 2) not null default 1400;

-- ───────── 주식 종목별 기록 ─────────
-- 이 그룹에 든 자산은 종목 단위로 기록한다 (is_product 와 같은 방식)
alter table public.asset_groups add column if not exists is_stock boolean not null default false;
update public.asset_groups set is_stock = true where name in ('주식', '펀드', 'ETF', '코인');

create table if not exists public.holdings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  group_id uuid references public.asset_groups on delete set null,
  name text not null,                                    -- 종목 이름
  ticker text,                                           -- SCHD, 005930 …
  currency text not null default 'KRW' check (currency in ('KRW', 'USD')),
  shares numeric(18, 6) not null default 0,              -- 몇 주
  avg_price numeric(18, 4) not null default 0,           -- 평균 매수가
  current_price numeric(18, 4),                          -- 지금 가격
  price_on date,                                         -- 그 가격을 적은 날
  is_dividend boolean not null default false,            -- 배당주인가
  dividend_manual bigint not null default 0,             -- 앱에 기록하기 전에 받은 배당 (원)
  memo text,
  sort int not null default 0,
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists holdings_user_idx on public.holdings (user_id, sort, created_at);

alter table public.holdings enable row level security;
drop policy if exists "own rows" on public.holdings;
create policy "own rows" on public.holdings for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert, update, delete on public.holdings to authenticated;
