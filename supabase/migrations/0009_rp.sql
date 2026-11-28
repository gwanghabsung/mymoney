-- 0009: RP(환매조건부채권)를 상품으로. 0008 다음에 실행하세요.

-- 상품 종류에 rp 를 더한다
alter table public.accounts drop constraint if exists accounts_product_type_check;
alter table public.accounts add constraint accounts_product_type_check
  check (product_type in ('deposit', 'saving', 'bond', 'rp'));

-- 임의형: 만기일이 없고 아무 때나 팔 수 있다. 만기형은 만기일이 있다.
alter table public.accounts add column if not exists open_ended boolean not null default false;

-- RP 그룹도 상품으로 기록하게 한다 (이미 켜 뒀으면 그대로)
update public.asset_groups set is_product = true where upper(name) in ('RP', '알피');
