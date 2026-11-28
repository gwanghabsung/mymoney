-- 0011: 배당금 기록을 어느 종목에서 나온 것인지 직접 잇기. 0010 다음에 실행하세요.

-- 지금까지는 메모나 티커로 짐작했는데, 기록할 때 종목을 고르면 그게 먼저다.
-- 종목을 지우면 기록은 남고 연결만 풀린다 (돈 기록을 잃지 않게).
alter table public.transactions
  add column if not exists holding_id uuid references public.holdings on delete set null;

create index if not exists transactions_holding_idx
  on public.transactions (user_id, holding_id) where holding_id is not null;
