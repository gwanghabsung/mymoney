# 가계부

나만 쓰는 자취 가계부 PWA. Next.js 16 + Supabase. 구상과 결정은 [PLAN.md](PLAN.md), 디자인 시안은 [design/mockup.html](design/mockup.html).

## 처음 한 번 설정

1. **Supabase 프로젝트 만들기** (무료). 지역은 Seoul(ap-northeast-2) 추천.
2. 대시보드 **SQL Editor**에 [supabase/migrations/0001_init.sql](supabase/migrations/0001_init.sql)을 통째로 붙여 넣고 실행.
3. **Authentication > Sign In / Providers > Email**
   - "Confirm email"을 끄면 가입 바로 로그인돼요. 켜 두면 메일 확인 후 로그인.
4. **Project Settings > API Keys**에서 URL과 Publishable key(또는 anon key)를 복사해 `.env.local`에 넣기. 형식은 [.env.example](.env.example).
5. `npm install` 후 `npm run dev`로 열고 **"처음이에요"에서 내 계정을 만들기**. 첫 로그인 때 기본 카테고리(식비 세부 5개 포함)와 자산 그룹이 자동으로 생겨요.
6. 계정을 만든 뒤 **Authentication > Sign In / Providers에서 "Allow new users to sign up"을 끄기.** 주소가 공개돼도 다른 사람이 가입하지 못하게.
7. Vercel 프로젝트 환경 변수에도 4번의 두 값을 똑같이 넣고 배포.

## 보안 메모

- 브라우저에 들어가는 키는 공개돼도 되는 키예요. 데이터는 모든 표에 켠 RLS(내 `user_id` 행만)가 지켜요.
- service_role 키, VAPID 비밀키, Gemini 키처럼 비밀인 값은 절대 `NEXT_PUBLIC_`으로 시작하는 변수에 넣지 않아요.

## 만든 단계

- [x] 1단계: DB 스키마·RLS, 로그인
- [x] 2단계: 입력 시트(지출·수입·이체, 세부 카테고리), 내역(달력·리스트), 카테고리 관리
- [x] 3단계: 예산, 홈
- [x] 4단계: 통계(월간·연간 꺾은선·카테고리 상세), 자산 탭 기본
- [ ] 5단계: PWA 설치 + 푸시(밤 9시, 예산 50·75·90%)
- [ ] 6단계: 정기지출
- [ ] 7단계: 자동기록(붙여넣기, 아이폰 단축어 문자)
- [ ] 8단계: 배당 탭
- [ ] 9단계: AI 월간 리포트(Gemini)

## 폴더

```
app/                 화면 주소(page.tsx 는 components/screens 를 감싸기만 함)
components/          공통 부품(입력 시트, 탭 바, 그래프, 아이콘)
components/screens/  화면별 코드
lib/                 Supabase 연결, 데이터 읽기·쓰기, 숫자·날짜 표시
supabase/migrations/ DB SQL
design/              디자인 시안
```
