-- 0015: 목표 금액에 기한. 0014 다음에 실행하세요.

-- 언제까지 모으고 싶은지. 정하면 매달 얼마씩 모아야 하는지 내 준다
alter table public.settings add column if not exists goal_date date;
