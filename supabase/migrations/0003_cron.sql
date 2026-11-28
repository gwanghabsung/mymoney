-- 밤 기록 알림 예약 작업. 0002 다음에 실행하세요.
-- 매시 정각에 Supabase 가 우리 앱의 /api/cron/nightly 를 부르고, 앱이 "지금이 그 사람이 정한 시각인지" 판단해서 보냅니다.
--
-- 실행 전에 아래 두 줄의 값을 내 것으로 바꾸세요.
--   app_url     : 배포한 주소 (예: https://mymoney-xxxx.vercel.app, 끝에 / 없이)
--   cron_secret : 아무도 모르는 긴 글자. Vercel 환경 변수 CRON_SECRET 과 똑같아야 합니다.

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- 값 보관 (service_role 만 읽을 수 있고, 앱의 anon 키로는 못 봅니다)
create table if not exists public.cron_config (
  key text primary key,
  value text not null
);
alter table public.cron_config enable row level security;  -- 정책을 만들지 않아 아무도 못 읽음

insert into public.cron_config (key, value) values
  ('app_url', 'https://여기에-내-주소.vercel.app'),
  ('cron_secret', '여기에-긴-비밀-글자')
on conflict (key) do update set value = excluded.value;

-- 매시 정각 (UTC 기준으로 돌지만, 보낼지 말지는 앱이 한국 시각으로 판단합니다)
select cron.unschedule('nightly-reminder') where exists (select 1 from cron.job where jobname = 'nightly-reminder');

select cron.schedule('nightly-reminder', '0 * * * *', $$
  select net.http_post(
    url := (select value from public.cron_config where key = 'app_url') || '/api/cron/nightly',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select value from public.cron_config where key = 'cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 20000
  );
$$);

-- 잘 돌았는지 보기:  select * from cron.job_run_details order by start_time desc limit 10;
