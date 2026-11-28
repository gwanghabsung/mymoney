-- 0005: 예금·적금·채권을 상품 단위로 기록, 통장 사용/미사용. 0004 다음에 실행하세요.

-- 상품 그룹: 이 그룹에 든 자산은 이율과 만기가 있는 상품으로 본다.
alter table public.asset_groups
  add column if not exists is_product boolean not null default false;
update public.asset_groups set is_product = true where name in ('예금', '적금', '채권', '펀드');

-- 상품 정보 (maturity_on 은 0001 에 이미 있음)
alter table public.accounts add column if not exists product_type text
  check (product_type in ('deposit', 'saving', 'bond'));   -- 예금 · 적금 · 채권
alter table public.accounts add column if not exists rate_pct numeric(6, 3);      -- 연 이율 %
alter table public.accounts add column if not exists started_on date;             -- 가입일
alter table public.accounts add column if not exists monthly_amount bigint;       -- 적금: 매달 넣는 돈
alter table public.accounts add column if not exists tax_pct numeric(5, 2) not null default 15.4;  -- 이자소득세
alter table public.accounts add column if not exists closed_on date;              -- 만기·해지한 날
alter table public.accounts add column if not exists closed_amount bigint;        -- 그때 실제로 받은 돈

-- 통장 사용/미사용. 안 쓰는 통장도 잔액은 순자산에 그대로 들어간다.
alter table public.accounts add column if not exists active boolean not null default true;
