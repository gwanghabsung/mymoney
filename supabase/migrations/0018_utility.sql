-- 0018: 관리비 묶음. 0017 다음에 실행하세요.
-- 집에 매달 들어가는 돈(공과금·통신·구독)을 정기지출에서 한 섹션으로 묶어 본다.

-- 이 큰 카테고리는 '관리비' 섹션으로 묶는다는 표시
alter table public.categories add column if not exists is_utility boolean not null default false;

update public.categories
   set is_utility = true
 where parent_id is null and kind = 'expense' and name in ('통신', '구독');

-- 전기·수도·가스를 담을 '공과금'. 이미 쓰던 '관리비'(고지서 한 장)는 그대로 둔다
insert into public.categories (user_id, kind, name, icon, color, is_utility, sort)
select distinct c.user_id, 'expense', '공과금', 'receipt', '#5a6f8f', true, 2
  from public.categories c
 where not exists (
   select 1 from public.categories x
    where x.user_id = c.user_id and x.parent_id is null and x.kind = 'expense' and x.name = '공과금'
 );

-- 세부 항목을 아직 안 만들었으면 만들어 준다 (달마다 얼마였는지 따로 세려면 세부가 있어야 함)
insert into public.categories (user_id, kind, parent_id, name, icon, color, sort)
select p.user_id, 'expense', p.id, v.name, v.icon, v.color, v.sort
  from public.categories p
  join (values
    ('공과금', '전기세',   'zap',        '#9a6a12', 1),
    ('공과금', '수도세',   'droplet',    '#35758f', 2),
    ('공과금', '가스비',   'flame',      '#b4553a', 3),
    ('통신',   '휴대폰비', 'smartphone', '#4d7fa8', 1),
    ('통신',   '인터넷비', 'wifi',       '#4d7fa8', 2)
  ) as v(parent, name, icon, color, sort) on v.parent = p.name
 where p.parent_id is null
   and p.kind = 'expense'
   and not exists (
     select 1 from public.categories c where c.parent_id = p.id and c.name = v.name
   );

-- 앞으로 처음 로그인하는 사람에게도 같은 모양으로
create or replace function public.seed_my_defaults()
returns void
language plpgsql security invoker set search_path = public as $$
declare
  food uuid; salary uuid; bank uuid; cash uuid; bills uuid; tel uuid;
begin
  if exists (select 1 from public.categories where user_id = auth.uid()) then
    return;
  end if;

  insert into public.categories (kind, name, icon, color, is_fixed, sort) values
    ('expense','월세','house','#3b5b8c',true,1),
    ('expense','카페','coffee','#8a6040',false,5),
    ('expense','생활용품','shopping-basket','#3f8f6a',false,6),
    ('expense','교통','bus','#3c7fbf',false,7),
    ('expense','의료','pill','#c8323a',false,9),
    ('expense','기타','ellipsis','#6b7688',false,99),
    ('income','배당금','coins','#9a6a12',false,2),
    ('income','중고거래','package','#3f8f6a',false,3),
    ('income','기타 수입','ellipsis','#6b7688',false,99);

  -- 관리비 섹션으로 묶이는 셋
  insert into public.categories (kind, name, icon, color, is_fixed, is_utility, sort)
    values ('expense','공과금','receipt','#5a6f8f',false,true,2) returning id into bills;
  insert into public.categories (kind, parent_id, name, icon, color, sort) values
    ('expense',bills,'전기세','zap','#9a6a12',1),
    ('expense',bills,'수도세','droplet','#35758f',2),
    ('expense',bills,'가스비','flame','#b4553a',3);

  insert into public.categories (kind, name, icon, color, is_fixed, is_utility, sort)
    values ('expense','통신','smartphone','#4d7fa8',true,true,3) returning id into tel;
  insert into public.categories (kind, parent_id, name, icon, color, sort) values
    ('expense',tel,'휴대폰비','smartphone','#4d7fa8',1),
    ('expense',tel,'인터넷비','wifi','#4d7fa8',2);

  insert into public.categories (kind, name, icon, color, is_fixed, is_utility, sort)
    values ('expense','구독','repeat','#7a5fb0',true,true,8);

  insert into public.categories (kind, name, icon, color, sort)
    values ('expense','식비','utensils','#c2703d',4) returning id into food;
  insert into public.categories (kind, parent_id, name, icon, color, sort) values
    ('expense',food,'외식','utensils','#c2703d',1),
    ('expense',food,'식료품','utensils','#c2703d',2),
    ('expense',food,'간식','utensils','#c2703d',3),
    ('expense',food,'배달음식','utensils','#c2703d',4),
    ('expense',food,'음료','utensils','#c2703d',5);

  insert into public.categories (kind, name, icon, color, sort)
    values ('income','급여','wallet','#087a54',1) returning id into salary;
  insert into public.categories (kind, parent_id, name, icon, color, sort) values
    ('income',salary,'월급','wallet','#087a54',1),
    ('income',salary,'상여','wallet','#087a54',2);

  insert into public.asset_groups (name, icon, color, sort) values ('통장','landmark','#4d7fa8',1) returning id into bank;
  insert into public.asset_groups (name, icon, color, sort) values ('현금','banknote','#3f8f6a',2) returning id into cash;
  insert into public.asset_groups (name, icon, color, sort) values
    ('적금','piggy-bank','#c2703d',3),
    ('주식','trending-up','#9a6a12',4),
    ('채권','scroll-text','#7a5fb0',5);
  insert into public.accounts (group_id, name, memo, sort) values
    (bank,'생활비 통장','체크카드 연결',1),
    (cash,'지갑',null,1);

  insert into public.settings default values on conflict do nothing;
  insert into public.dividend_goal default values on conflict do nothing;
end $$;
