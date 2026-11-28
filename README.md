# 가계부

나만 쓰는 자취 가계부 PWA. Next.js 16 + Supabase. 구상과 결정은 [PLAN.md](PLAN.md), 디자인 시안은 [design/mockup.html](design/mockup.html).

## 처음 한 번 설정

1. **Supabase 프로젝트 만들기** (무료). 지역은 Seoul(ap-northeast-2) 추천.
2. 대시보드 **SQL Editor**에 [supabase/migrations/](supabase/migrations/) 안의 SQL을 번호 순서대로 한 번씩 실행.
   - `0001_init.sql` 표와 RLS
   - `0002_grants.sql` 로그인한 사용자에게 표 권한 (이게 없으면 화면이 계속 로딩돼요)
   - `0003_cron.sql` 밤 기록 알림 예약 (아래 "알림 켜기" 참고. 나중에 해도 돼요)
   - `0004_debt_dividend.sql` 자산에 부채, 배당 목표 설정
   - `0005_products.sql` 예적금·채권 상품 기록, 통장 사용/미사용
   - `0006_recurring_cron.sql` 정기지출 자동 기록 예약 (0003 을 먼저 해야 해요)
3. **Authentication > Sign In / Providers > Email**
   - "Confirm email"을 끄면 가입 바로 로그인돼요. 켜 두면 메일 확인 후 로그인.
4. **Project Settings > API Keys**에서 URL과 Publishable key(또는 anon key)를 복사해 `.env.local`에 넣기. 형식은 [.env.example](.env.example).
5. `npm install` 후 `npm run dev`로 열고 **"처음이에요"에서 내 계정을 만들기**. 첫 로그인 때 기본 카테고리(식비 세부 5개 포함)와 자산 그룹이 자동으로 생겨요.
6. 계정을 만든 뒤 **Authentication > Sign In / Providers에서 "Allow new users to sign up"을 끄기.** 주소가 공개돼도 다른 사람이 가입하지 못하게.
7. Vercel 프로젝트 환경 변수에도 `.env.local`의 값을 똑같이 넣고 배포.

## 아이폰에 설치하기

1. 사파리로 배포한 주소를 열어요.
2. 아래 **공유 버튼 > 홈 화면에 추가**.
3. 홈 화면에 생긴 **가계부 앱으로 열어요.** 알림은 이 앱에서만 켤 수 있어요.

## 알림 켜기

**1) 알림 키 만들기** (한 번만)

```
npx web-push generate-vapid-keys
```

나온 두 값을 `.env.local`과 **Vercel 환경 변수**에 넣어요.
- `NEXT_PUBLIC_VAPID_PUBLIC_KEY` (공개용)
- `VAPID_PRIVATE_KEY` (비밀)
- `VAPID_SUBJECT` 는 `mailto:내메일@example.com` 형식

**2) 앱에서 켜기**

홈 화면에 설치한 앱을 열고 **설정 > 알림 > [켜기]**. 아이폰이 물어보면 허용하세요.
[시험 알림] 버튼으로 잘 오는지 바로 확인할 수 있어요.

이제 **예산 알림**(50·75·90%)이 와요. 기록을 저장할 때 서버가 계산하고, 같은 단계는 한 달에 한 번만 보내요. 월세 같은 고정비는 빼고 계산해요.

**3) 밤 기록 알림** (예약 작업이 필요해요)

- Vercel 환경 변수에 두 개를 더 넣어요.
  - `CRON_SECRET`: 아무 긴 글자 (예: `npx web-push generate-vapid-keys`의 비밀키를 그대로 써도 돼요)
  - `SUPABASE_SECRET_KEY`: Supabase의 **Secret key**(`sb_secret_...` 또는 service_role)
- [supabase/migrations/0003_cron.sql](supabase/migrations/0003_cron.sql)을 열어 맨 위 두 값(`app_url`, `cron_secret`)을 내 것으로 바꾸고 SQL Editor에서 실행해요.
- Supabase가 매시 정각에 앱을 부르고, 앱이 설정에서 고른 시각(기본 밤 9시)에만 알림을 보내요.

**알아 둘 것**
- 아이폰은 **iOS 16.4 이상**에서, **홈 화면에 설치한 앱**에서만 알림을 받아요. 사파리 탭에서는 못 켜요.
- 컴퓨터(크롬·엣지·사파리)에서는 설치 없이 바로 켤 수 있어요.
- 알림을 한 번 막으면 앱에서 다시 못 켜요. 아이폰 **설정 > 알림 > 가계부**에서 허용으로 바꿔야 해요.
- 알림은 기기마다 따로 켜요. 폰과 컴퓨터 둘 다 켜면 둘 다 와요.

## 업데이트 기록

새 기능을 올릴 때마다 [lib/changelog.ts](lib/changelog.ts) 맨 위에 날짜와 요약을 한 칸 더해요. 앱의 **설정 > 업데이트 기록**에서 바로 볼 수 있어요.

## 정기지출

**설정 > 정기지출**에서 월세·구독처럼 매달 나가는 돈을 만들어 둬요.

- **바로 기록**: 그날 알아서 기록돼요. 금액이 늘 같은 것에 좋아요.
- **확인 후**: 관리비처럼 금액이 달마다 다를 때. **자동기록**에서 금액을 고쳐 넣어요.
- 31일처럼 없는 날은 그달 말일에 기록해요.
- 앱을 열 때 밀린 달을 채워요(최대 12번). 앱을 안 열어도 되게 하려면 [0006_recurring_cron.sql](supabase/migrations/0006_recurring_cron.sql)을 실행해 매일 새벽 5시 예약을 걸어 두세요.

## 자동기록

**자동기록**(홈 오른쪽 위 받은함)에 확인 대기가 쌓이고, 맞는지 보고 넣어요.

- **붙여넣기**: 토스·카카오톡 알림을 길게 눌러 복사한 뒤 [알림 붙여 넣어 추가].
- **문자(단축어)**: 자동기록 > 오른쪽 위 연결 버튼에서 **내 주소**를 복사해, 아이폰 단축어 자동화(메시지)에서 그 주소로 보내게 해요. 넣을 값은 안내 화면에 있어요.
- 전에 같은 가게로 적은 적이 있으면 **카테고리를 추측**해 줘요. 다르면 [고쳐서 기록]으로 바꿔요.
- 주소가 새면 **[주소 새로 만들기]**로 바꾸면 돼요. 전에 만든 단축어는 더 이상 안 통해요.
- 문자 자동기록은 서버에서 `SUPABASE_SECRET_KEY` 를 쓰므로 Vercel 환경 변수에 넣어야 동작해요.

아이폰은 다른 앱의 알림(토스·카카오톡)을 넘겨 주지 않아서 **문자만** 자동으로 받을 수 있어요.

## 보안 메모

- 브라우저에 들어가는 키(`NEXT_PUBLIC_*`)는 공개돼도 되는 키예요. 데이터는 모든 표에 켠 RLS(내 `user_id` 행만)가 지켜요.
- `VAPID_PRIVATE_KEY`, `SUPABASE_SECRET_KEY`, `CRON_SECRET` 은 서버에서만 써요. 절대 `NEXT_PUBLIC_`으로 시작하는 이름에 넣지 않아요.

## 만든 단계

- [x] 1단계: DB 스키마·RLS, 로그인
- [x] 2단계: 입력 시트(지출·수입·이체, 세부 카테고리), 내역(달력·리스트), 카테고리 관리
- [x] 3단계: 예산, 홈
- [x] 4단계: 통계(월간·연간 꺾은선·카테고리 상세), 자산 탭 기본 / PC 화면
- [x] 5단계: PWA 설치 + 푸시(밤 기록 알림, 예산 50·75·90%)
- [x] 8단계: 배당 탭 / 자산에 부채 / 화면 밝기 / 카테고리 순서·세부 지우기
- [x] 예적금·채권 상품 기록(이율·만기·세금·만기 수령액), 통장 사용/미사용
- [x] 6단계: 정기지출(월반복, 바로 기록·확인 후), 자동기록 확인 화면
- [x] 7단계: 자동기록(붙여넣기, 아이폰 단축어 문자)
- [ ] 8단계: 배당 탭
- [ ] 9단계: AI 월간 리포트(Gemini)

## 폴더

```
app/                 화면 주소(page.tsx 는 components/screens 를 감싸기만 함)
app/api/             서버 코드(알림 보내기, 예약 작업)
app/manifest.ts      설치 정보, app/icon*.tsx 앱 아이콘
components/          공통 부품(입력 시트, 탭 바·PC 메뉴, 그래프, 아이콘)
components/screens/  화면별 코드
lib/                 Supabase 연결, 데이터 읽기·쓰기, 숫자·날짜 표시
lib/server/          서버 전용(비밀 키를 다룸)
lib/changelog.ts     업데이트 기록 (새 기능을 올릴 때마다 맨 위에 한 칸 더하기)
public/sw.js         알림을 받아 띄우는 서비스 워커
supabase/migrations/ DB SQL
design/              디자인 시안
```
