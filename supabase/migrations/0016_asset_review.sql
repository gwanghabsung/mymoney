-- 0016: AI 자산 분배 진단. 0015 다음에 실행하세요.

create table if not exists public.asset_reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  input jsonb not null,     -- 코드가 센 숫자 (AI 는 이 숫자만 쓴다)
  output jsonb not null,    -- AI 가 쓴 글
  model text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists asset_reviews_user_idx on public.asset_reviews (user_id, created_at desc);

alter table public.asset_reviews enable row level security;
drop policy if exists "own rows" on public.asset_reviews;
create policy "own rows" on public.asset_reviews for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert, update, delete on public.asset_reviews to authenticated;
