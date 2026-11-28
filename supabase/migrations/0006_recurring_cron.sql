-- 0006: 정기지출 자동 기록 예약. 0005 다음에 실행하세요.
-- 앱을 열 때도 밀린 정기지출을 채우지만, 앱을 한동안 안 열어도 제때 기록되게 예약을 겁니다.
-- 0003_cron.sql 에서 만든 cron_config(app_url, cron_secret)을 그대로 씁니다. 0003 을 아직 안 했으면 그것부터 하세요.

select cron.unschedule('recurring-daily') where exists (select 1 from cron.job where jobname = 'recurring-daily');

-- 매일 UTC 20:00 = 한국 시간 새벽 5시
select cron.schedule('recurring-daily', '0 20 * * *', $$
  select net.http_post(
    url := (select value from public.cron_config where key = 'app_url') || '/api/cron/recurring',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select value from public.cron_config where key = 'cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
$$);

-- 잘 돌았는지 보기:  select * from cron.job_run_details order by start_time desc limit 10;
