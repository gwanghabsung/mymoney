-- 0013: 마이페이지 (닉네임·나이·목표 금액·평균 급여). 0012 다음에 실행하세요.

alter table public.settings add column if not exists nickname text;
-- 나이는 태어난 해로 두어야 해가 바뀌어도 맞는다
alter table public.settings add column if not exists birth_year int check (birth_year between 1900 and 2200);
-- 모으고 싶은 순자산
alter table public.settings add column if not exists goal_amount bigint not null default 0;
alter table public.settings add column if not exists goal_label text;
-- 한 달에 손에 들어오는 돈 (저축 비율을 낼 때 쓴다)
alter table public.settings add column if not exists monthly_income bigint not null default 0;
-- 이 앱을 쓰기 시작한 날
alter table public.settings add column if not exists joined_on date not null default current_date;

-- 쓰던 사람은 가장 오래된 기록 날로 맞춘다 (least 는 null 을 건너뛴다)
update public.settings s
   set joined_on = least(s.joined_on, (select min(t.occurred_at)::date from public.transactions t where t.user_id = s.user_id))
 where exists (select 1 from public.transactions t where t.user_id = s.user_id);
