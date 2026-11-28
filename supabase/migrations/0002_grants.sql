-- 0001 다음에 실행하세요. (0001 을 이미 실행했으면 이것만 실행)
-- 새 Supabase 프로젝트는 SQL 로 만든 표에 권한을 자동으로 주지 않아서, 로그인한 사용자(authenticated)가 표를 못 읽었어요.
-- 로그인한 사용자에게만 권한을 주고, 어떤 행을 볼 수 있는지는 0001 의 RLS("내 행만")가 정해요.
-- 로그인 안 한 사람(anon)에게는 아무 권한도 주지 않아요.

grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;

-- 앞으로 이 스키마에 만드는 표에도 같은 권한을 자동으로
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
