-- 0019: 달러로 들어온 배당. 0018 다음에 실행하세요.

-- 달러로 들어온 돈은 달러 금액을 그대로 적어 둔다.
-- amount(원) 은 들어온 날 환율로 바꿔 넣은 값이라 그대로 두고 (계좌 잔액·수입 합계가 이걸 쓴다),
-- 배당률처럼 다른 주식 숫자와 나란히 놓고 보는 곳에서는 이 달러 값을 지금 환율로 다시 센다.
-- null 이면 원으로 들어온 평범한 기록이다.
alter table public.transactions add column if not exists amount_usd numeric(14, 2);

comment on column public.transactions.amount_usd is
  '달러로 들어온 금액. null 이면 원 기록. amount(원) 은 들어온 날 환율로 바꾼 값';
