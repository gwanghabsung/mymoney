-- 0014: 기간 전체 통계. 0013 다음에 실행하세요.

-- 달로 나누지 않고 한 번에 더한다. 몇 해치를 봐도 줄 수가 카테고리 수만큼이라
-- Supabase 의 한 번 1000줄 제한에 걸리지 않는다.
create or replace function public.category_range_totals(p_from date, p_to date)
returns table (kind text, category_id uuid, parent_category_id uuid, total bigint, cnt int)
language sql stable security invoker set search_path = public as $$
  select t.kind,
         t.category_id,
         coalesce(c.parent_id, c.id) as parent_category_id,
         sum(t.amount)::bigint as total,
         count(*)::int as cnt
  from public.transactions t
  left join public.categories c on c.id = t.category_id
  where t.kind in ('expense', 'income')
    and (t.occurred_at at time zone 'Asia/Seoul')::date >= p_from
    and (t.occurred_at at time zone 'Asia/Seoul')::date < p_to
  group by 1, 2, 3
$$;

-- 기간 안에서 달마다 수입·지출만 (카테고리로 나누지 않아 한 해에 24줄)
create or replace function public.month_totals(p_from date, p_to date)
returns table (month text, kind text, total bigint, cnt int)
language sql stable security invoker set search_path = public as $$
  select to_char(t.occurred_at at time zone 'Asia/Seoul', 'YYYY-MM') as month,
         t.kind,
         sum(t.amount)::bigint as total,
         count(*)::int as cnt
  from public.transactions t
  where t.kind in ('expense', 'income')
    and (t.occurred_at at time zone 'Asia/Seoul')::date >= p_from
    and (t.occurred_at at time zone 'Asia/Seoul')::date < p_to
  group by 1, 2
$$;

-- 기록이 언제부터 언제까지 있는지. '전체' 로 볼 때 범위를 잡는 데 쓴다
create or replace function public.tx_span()
returns table (first_on date, last_on date, cnt int)
language sql stable security invoker set search_path = public as $$
  select min((occurred_at at time zone 'Asia/Seoul')::date) as first_on,
         max((occurred_at at time zone 'Asia/Seoul')::date) as last_on,
         count(*)::int as cnt
  from public.transactions
  where kind in ('expense', 'income')
$$;

grant execute on function public.category_range_totals(date, date) to authenticated;
grant execute on function public.month_totals(date, date) to authenticated;
grant execute on function public.tx_span() to authenticated;
