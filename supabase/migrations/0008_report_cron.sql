-- 0008: AI 월간 리포트. 0007 다음에 실행하세요.
-- 리포트 표(reports, report_promises)는 0001 에서 이미 만들었습니다. 여기서는 알림 설정과 예약만 더합니다.

-- 리포트가 나오면 알림을 받을지
alter table public.settings add column if not exists report_alert boolean not null default true;

-- 리포트를 찾을 때 쓰는 차례
create index if not exists reports_month_idx on public.reports (user_id, month desc);
create index if not exists report_promises_month_idx on public.report_promises (user_id, month);

-- ───────── 매달 1일 아침에 지난달 리포트 만들기 ─────────
-- 0003_cron.sql 에서 만든 cron_config(app_url, cron_secret)을 그대로 씁니다. 0003 을 아직 안 했으면 그것부터 하세요.
-- 리포트를 쓰려면 Vercel 환경 변수에 GEMINI_API_KEY 와 SUPABASE_SECRET_KEY 가 있어야 합니다.

select cron.unschedule('monthly-report') where exists (select 1 from cron.job where jobname = 'monthly-report');

-- 매월 1일 UTC 00:00 = 한국 시간 1일 아침 9시
select cron.schedule('monthly-report', '0 0 1 * *', $$
  select net.http_post(
    url := (select value from public.cron_config where key = 'app_url') || '/api/cron/report',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select value from public.cron_config where key = 'cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000
  );
$$);

-- 잘 돌았는지 보기:  select * from cron.job_run_details order by start_time desc limit 10;
