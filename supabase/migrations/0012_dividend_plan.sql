-- 0012: 배당주의 배당 주기와 1주당 배당금. 0011 다음에 실행하세요.

-- 얼마나 자주 주는지와 한 번에 1주당 얼마를 주는지를 적어 두면
-- 받은 기록이 쌓이기 전에도 연 배당률과 예상 월 배당을 낼 수 있다.
alter table public.holdings
  add column if not exists pay_freq text
  check (pay_freq in ('weekly', 'monthly', 'quarterly', 'semiannual', 'annual'));

-- 한 번에 1주당 받는 배당 (그 종목의 통화 그대로, 세금 떼기 전)
alter table public.holdings add column if not exists dps numeric(18, 6) not null default 0;

-- 배당률을 종목에 적어 둔 배당으로 낼 수 있게 ('planned')
alter table public.dividend_goal drop constraint if exists dividend_goal_yield_mode_check;
alter table public.dividend_goal add constraint dividend_goal_yield_mode_check
  check (yield_mode in ('manual', 'trailing', 'planned'));
