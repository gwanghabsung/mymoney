-- 0010: 종목 매수·매도 기록, 배당을 종목과 잇기. 0007 다음에 실행하세요.

-- ───────── 매매 기록 ─────────
-- 보유량과 평단을 손으로 고치는 대신, 산 날·판 날을 적으면 거기서 다시 센다.
alter table public.holdings add column if not exists realized numeric(18, 2) not null default 0;  -- 팔아서 실제로 번 돈

create table if not exists public.trades (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  holding_id uuid not null references public.holdings on delete cascade,
  kind text not null check (kind in ('buy', 'sell')),
  traded_on date not null default current_date,
  shares numeric(18, 6) not null check (shares > 0),
  price numeric(18, 4) not null check (price >= 0),   -- 1주 값 (종목의 통화 그대로)
  fee numeric(14, 2) not null default 0,              -- 수수료·세금 (종목의 통화 그대로)
  memo text,
  created_at timestamptz not null default now()
);

create index if not exists trades_holding_idx on public.trades (user_id, holding_id, traded_on, created_at);

alter table public.trades enable row level security;
drop policy if exists "own rows" on public.trades;
create policy "own rows" on public.trades for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert, update, delete on public.trades to authenticated;

-- ───────── 보유량·평단·실현 손익 다시 세기 (이동평균법) ─────────
-- 살 때마다 평단을 다시 내고, 팔 때는 그때 평단과의 차이를 실현 손익으로 쌓는다.
-- 수수료는 살 때는 원금에 더하고, 팔 때는 번 돈에서 뺀다.
create or replace function public.recalc_holding(p_holding uuid)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  t record;
  sh numeric := 0;    -- 지금 몇 주
  cost numeric := 0;  -- 지금 들고 있는 몫에 들어간 돈
  avg numeric := 0;   -- 평단
  got numeric := 0;   -- 팔아서 번 돈 모두
begin
  for t in
    select kind, shares, price, fee from public.trades
    where holding_id = p_holding order by traded_on, created_at
  loop
    if t.kind = 'buy' then
      cost := cost + t.shares * t.price + t.fee;
      sh := sh + t.shares;
      if sh > 0 then avg := cost / sh; end if;
    else
      got := got + t.shares * (t.price - avg) - t.fee;
      cost := greatest(0, cost - t.shares * avg);
      sh := greatest(0, sh - t.shares);
      if sh = 0 then cost := 0; end if;
    end if;
  end loop;

  update public.holdings
     set shares = sh,
         avg_price = case when sh > 0 then avg else avg_price end,
         realized = got
   where id = p_holding;
end $$;

grant execute on function public.recalc_holding(uuid) to authenticated;

create or replace function public.trades_sync()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  perform public.recalc_holding(coalesce(new.holding_id, old.holding_id));
  if tg_op = 'UPDATE' and new.holding_id is distinct from old.holding_id then
    perform public.recalc_holding(old.holding_id);
  end if;
  return null;
end $$;

drop trigger if exists trades_sync on public.trades;
create trigger trades_sync after insert or update or delete on public.trades
  for each row execute function public.trades_sync();

-- 지금까지 손으로 적어 둔 보유분을 첫 매수 기록으로 옮긴다 (한 번만)
insert into public.trades (user_id, holding_id, kind, traded_on, shares, price, memo)
select h.user_id, h.id, 'buy', h.created_at::date, h.shares, h.avg_price, '처음 적어 둔 보유분'
  from public.holdings h
 where h.shares > 0
   and not exists (select 1 from public.trades t where t.holding_id = h.id);

-- ───────── 배당 원금을 어디서 볼지 ─────────
-- 'holdings' = 배당주로 표시한 종목의 평가금액, 'groups' = 고른 자산 그룹의 잔액
alter table public.dividend_goal
  add column if not exists principal_mode text not null default 'holdings'
  check (principal_mode in ('holdings', 'groups'));

-- 쓰던 사람은 하던 방식(그룹)을 그대로 쓰게 둔다
update public.dividend_goal set principal_mode = 'groups'
 where array_length(principal_group_ids, 1) > 0;
