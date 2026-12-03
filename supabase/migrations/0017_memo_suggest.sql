-- 0017: 메모 말 추천. 0016 다음에 실행하세요.

-- 전에 적어 둔 메모에서 골라 준다. "닭" 만 쳐도 "닭가슴살" 이 나오게.
-- 앞에서부터 맞는 것을 먼저, 그다음 많이 쓴 것, 그다음 최근에 쓴 것 순서로.
create or replace function public.memo_suggest(p_q text, p_kind text default null)
returns table (memo text, cnt int, last_at timestamptz)
language sql stable security invoker set search_path = public as $$
  select t.memo,
         count(*)::int as cnt,
         max(t.occurred_at) as last_at
    from public.transactions t
   where t.memo is not null
     and length(btrim(t.memo)) > 0
     and (p_kind is null or t.kind = p_kind)
     and t.memo ilike '%' || p_q || '%'
     and lower(btrim(t.memo)) <> lower(btrim(p_q))
   group by t.memo
   order by (case when t.memo ilike p_q || '%' then 0 else 1 end),
            count(*) desc,
            max(t.occurred_at) desc
   limit 6
$$;

grant execute on function public.memo_suggest(text, text) to authenticated;

-- 메모로 찾을 일이 많아지니 길게 쌓여도 빠르게
create index if not exists transactions_memo_idx on public.transactions (user_id, memo) where memo is not null;
