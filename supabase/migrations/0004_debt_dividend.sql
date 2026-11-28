-- 0004: 자산 그룹에 부채, 배당 목표 설정. 0003 다음에 실행하세요.

-- 자산 그룹을 '자산'과 '부채'로 나눈다.
-- 부채 계좌는 잔액을 마이너스로 저장하고(예: -5,000,000), 화면에는 "남은 빚 5,000,000원"으로 보여 준다.
-- 통장에서 부채 계좌로 이체하면 잔액이 0 쪽으로 올라가므로 갚는 계산이 저절로 맞는다.
alter table public.asset_groups
  add column if not exists kind text not null default 'asset' check (kind in ('asset', 'debt'));

-- 배당 목표에 "무엇을 원금으로 볼지"와 "어떤 카테고리가 배당인지"를 둔다.
alter table public.dividend_goal
  add column if not exists principal_group_ids uuid[] not null default '{}';
alter table public.dividend_goal
  add column if not exists category_id uuid references public.categories on delete set null;
