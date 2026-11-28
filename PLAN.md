# 개인 가계부 PWA 구상 (v1, 2026-11-28)

## 1. 기술 선택

| 항목 | 선택 | 이유 |
|---|---|---|
| DB | **Supabase (무료)** | 가계부는 표 데이터라 Postgres가 잘 맞음. 월별·연별·카테고리별 합계를 SQL 한 줄(`SUM … GROUP BY`)로 계산. 로그인, 행 단위 보안(RLS), 예약 작업(pg_cron), 서버 함수(Edge Functions)까지 무료에 들어 있음 |
| 화면 | Next.js(App Router) + TypeScript + Tailwind | Vercel 배포가 가장 쉬움 |
| PWA | 서비스 워커 + manifest (Serwist) | 아이폰 홈 화면 설치, 푸시 수신 |
| 푸시 | Web Push(VAPID) + `web-push` | iOS 16.4 이상, 홈 화면에 설치한 앱에서만 동작 |
| 예약 작업 | Supabase pg_cron 이 Edge Function 호출 | 밤 알림, 정기지출 생성. Vercel 무료 크론(하루 1회)보다 자유로움 |
| 글꼴 | Pretendard | 토스식 가이드와 같음 |

Firebase를 안 고른 이유: Firestore는 문서형이라 "11월 식비 합계", "올해 월별 지출" 같은 집계를 직접 코드로 모아야 하고, 읽기 횟수 과금 구조라 통계 화면이 늘수록 불리함.

### Supabase 무료에서 알아 둘 것
- **7일 동안 아무 요청이 없으면 프로젝트가 일시 정지**돼요(데이터는 남고 대시보드에서 다시 켜면 됨). 매일 밤 알림 크론이 DB를 건드리므로 사실상 안 멈춤.
- 용량 500MB. 가계부 기록 수십만 건도 충분.
- **코드는 공개해도 되지만 데이터는 막아야 해요.** 브라우저에 들어가는 anon 키는 공개돼도 괜찮게 설계된 키라서, 대신 로그인 + RLS(내 user_id 행만 읽기·쓰기)를 꼭 켜야 함. 안 켜면 누구나 내 가계부를 읽고 지울 수 있음. service_role 키, VAPID 비밀키, 단축어 웹훅 토큰은 Vercel·Supabase 환경변수에만 둠.

## 2. 가능 / 불가능 정리

| 기능 | 판정 | 방법 / 이유 |
|---|---|---|
| 지출·수입·이체 입력 | 가능 | 이체는 계좌 간 이동이라 수입·지출 합계에서 뺌 |
| 카테고리 계속 만들기 | 가능 | 지출·수입 따로, 아이콘·색·순서·숨기기 |
| 월별·연별 통계 | 가능 | SQL 집계 |
| 달력 보기 / 리스트 보기 | 가능 | |
| 월별 카테고리 예산, 사용 %·남은 돈 | 가능 | 지난달 예산 복사 버튼 |
| 예산 50·75·90% 푸시 | 가능 | 기록을 저장할 때 서버가 비율을 계산해 넘은 단계만 한 번씩 보냄(중복 방지 기록) |
| 매일 밤 기록 알림 | 가능 | 밤 9시 크론. 오늘 이미 썼으면 문구를 바꾸거나 건너뜀 |
| 정기지출(월반복) | 가능 | 매일 새벽 크론이 그날 항목 생성. 31일 같은 날은 말일로. "바로 기록" / "확인 후 기록" 선택 |
| 아이폰 설치(PWA) | 가능 | 사파리 공유 > 홈 화면에 추가. 푸시는 설치한 뒤에만 켤 수 있음 |
| 배당 목표·누적·필요 원금·이번 달 매수액 | 가능 | 목표 월배당, 목표 날짜, 배당률(직접 입력 또는 최근 12개월 실적으로 계산)로 계산 |
| **토스 앱 알림 읽기** | **불가능** | 아이폰은 다른 앱의 알림 내용을 어떤 앱에도 넘겨 주지 않아요. 앱스토어 정식 앱도 못 함(안드로이드만 가능) |
| **카카오톡 알림 읽기** | **불가능** | 같은 이유. 배당 알림톡, 카드 알림톡 모두 해당 |
| **문자(SMS) 직접 읽기** | **불가능** | 웹앱은 문자함 접근 권한이 없음 |
| 문자로 자동기록 | **우회 가능** | 아이폰 **단축어 > 자동화 > 메시지**: "특정 번호나 '승인' 글자가 든 문자를 받으면" 우리 서버로 내용을 보냄(iOS 17부터 묻지 않고 바로 실행 가능). 카드·은행·증권사 알림을 **문자로 받도록** 바꾸면 자동기록 탭에 임시 기록이 쌓임 |
| 토스·카톡 알림을 기록 | **반자동** | 알림을 길게 눌러 복사 > 앱의 "붙여 넣어 추가" 한 번. 파서가 금액·가게·시간을 뽑아 임시 기록으로 |
| 공유 시트로 보내기 | iOS PWA 불가 | Web Share Target을 아이폰 사파리가 지원 안 함. 대신 단축어 "공유 시트에서 받기"로 텍스트·스크린샷을 서버로 보내는 길은 있음 |
| 스크린샷 글자 읽기(OCR) | 가능하지만 v2 | 알림 스크린샷을 올리면 읽어서 임시 기록. 외부 OCR·AI API 비용이 들어 나중에 |
| 토스 계좌 내역 자동 연동 | 불가능 | 토스는 개인에게 열린 API가 없음. 오픈뱅킹·마이데이터는 사업자 등록·인가가 필요 |
| AI 월간 리포트 | 가능 | 매월 1일 Gemini 2.5 Flash가 지난달 숫자로 리포트를 씀. 숫자 계산과 등급은 코드가 하고 AI는 글만 (6장) |
| 주식 시세 자동 반영 | 일부 가능, v2 | 미국 주식은 무료 시세 API가 있지만 횟수 제한. 국내 주식은 무료로 쓸 만한 곳이 적음. v1은 보유 원금을 직접 입력 |

정리: **"알림을 몰래 읽어서 자동 기록"은 아이폰에서는 누구도 못 해요.** 현실적인 최선은
1) 카드·은행·증권사 알림을 문자로 받기 + 단축어 자동화(진짜 자동),
2) 토스·카톡 알림은 복사해서 붙여 넣기(두 번 누르기),
3) 정기지출과 배당 예정일은 앱이 스스로 임시 기록 만들기.
세 군데에서 들어온 것이 모두 **자동기록 탭**에 "확인 대기"로 모이고, [맞아요]를 누르면 진짜 기록이 돼요.

## 3. 화면 구성

하단 탭 5개: **홈 · 내역 · 통계 · 자산 · 배당** (2026-11-28 결정: 탭이 6개가 되지 않게 자동기록은 홈으로)
홈 오른쪽 위: 받은함(자동기록, 빨간 숫자) · 톱니(설정)

- 홈: 이번 달 지출·수입, 전체 예산 사용 %·남은 돈·하루 쓸 수 있는 돈, 많이 쓴 카테고리 예산, 확인 대기 자동기록 배너, 오늘 내역, + 버튼
- 내역: [달력 | 리스트] 전환, 지출·수입·이체 거르기, 검색
- 입력 시트: [지출 | 수입 | 이체] > 금액 > 카테고리 > (선택) 세부 카테고리. 큰 카테고리를 누르면 세부 칩이 펼쳐짐(식비: 외식·식료품·간식·배달음식·음료). 안 고르면 큰 카테고리로 기록. 세부도 개수 제한 없음. 날짜(오늘)·결제수단(마지막에 쓴 것)은 미리 채움. 버튼 "12,000원 지출 기록하기"
- 통계: [월간 | 연간], 카테고리 비율, 지난달 비교, 고정비 빼고 보기. 연간은 수입·지출 꺾은선 2개. 월간 맨 위에 "AI 리포트" 배너
- AI 월간 리포트: 등급, 한 줄 요약, 잘한 것, 혼날 것, 지난달 약속 확인, 다음 달 할 일 3개, 예산 제안([적용하기]), 마무리 (6장)
- 카테고리 상세(통계에서 카테고리를 누르면): 올해 달마다 그 카테고리 지출 꺾은선, 세부 카테고리별 금액, 아래에 고른 달 내역 전체(세부 칩으로 거르기). 점이나 달 칩을 누르면 그달로
- 상품 기록(자산 > 상품 기록): 지금 굴리는 예적금·채권과 끝낸 상품. 넣은 돈, 이자(세후), 만기에 받을 돈. 끝낼 때 **실제로 받은 돈과 그중 이자**를 적으면 연 환산 **실제 이율**과, 같은 돈을 **한국 기준금리** 예금에 뒀을 때보다 얼마 더 벌었는지(기회비용)를 보여 줌. 기준금리와 환율은 설정에 두고 화면에서 고침
- 주식 기록(자산 > 주식 기록): 종목마다 몇 주·평단·현재가(원/달러)를 적어 평가금액·매매차익·수익률. 배당주는 그 종목으로 받은 배당(티커·메모로 맞춤)까지 더해 실제 이득과 실수익률. 종목 평가금액은 그 그룹의 금액과 순자산에 함께 들어감(증권사 계좌에는 예수금만 남기기)
- 자산: 그룹(통장·현금·적금·주식·채권, 이름 직접 추가 가능) 안에 자산 여러 개. 그룹은 **자산 또는 부채**이고, 자산 그룹은 **상품 그룹**으로 둘 수 있음(예적금·채권: 이율·가입일·만기일·세금을 적으면 만기 수령액을 단리로 계산). 통장은 **사용 중/안 씀**으로 나눔(잔액은 그대로 세고 입력할 때만 뒤로). 부채는 잔액을 마이너스로 저장하고 화면에는 '남은 빚'으로 보이며 순자산에서 뺌. **그룹·자산 모두 개수 제한 없음**. 순자산, 그룹 비율 막대. 이체를 기록하면 양쪽 잔액이 같이 움직임. 적금은 매달 넣는 돈을 정기 이체로 묶음. 자산 그룹은 **종목 그룹**으로도 둘 수 있음(주식·ETF: 종목 단위로 기록). 자산 잔액은 원금 기준이고 배당 탭의 "지금 원금"으로 쓰임
- 배당: 목표 월배당 진행률, 누적 배당, 필요 원금, 이번 달 살 금액과 진행. 원금으로 볼 자산 그룹과 배당 카테고리는 목표 창에서 고름. 배당률은 직접 적거나 최근 12개월 실적으로
- 자동기록(홈에서 들어감): 확인 대기 / 기록했어요 / 넘겼어요. 카드에서 금액을 고쳐 넣을 수 있음. 지금은 정기지출 '확인 후'가 들어오고, 문자·붙여넣기는 7단계
- 설정: 예산, 카테고리(개수 제한 없음, 순서 바꾸기·세부 지우기), 정기지출, 알림(50·75·90%, 밤 9시), 화면 밝기(기기 설정/밝게/어둡게, 기기마다 따로), 업데이트 기록, 데이터 내보내기

## 4. 데이터 모델(초안)

```
asset_groups    id, name(통장|현금|적금|주식|채권|직접 만든 이름), icon, color, sort
accounts        id, group_id, name, memo, opening_balance, maturity_on, sort, hidden
                (잔액 = opening_balance + 이 계좌로 들어온 기록 - 나간 기록)
categories      id, kind(expense|income), parent_id(null이면 큰 카테고리), name, icon, color, is_fixed, sort, hidden
                (세부 카테고리는 parent_id로 2단계까지. 예산·통계는 큰 카테고리 기준, 세부는 상세 화면에서 나눠 봄)
transactions    id, kind(expense|income|transfer), amount, occurred_at, category_id,
                account_id, to_account_id, memo, source(manual|sms|paste|recurring|dividend), ticker
budgets         month('2026-11'), category_id(null이면 전체), amount
recurring_rules id, kind, amount, category_id, account_id, day_of_month, mode(auto|confirm), active, last_run_on
inbox_items     id, source, raw_text, parsed(json), status(pending|approved|rejected), created_at
dividend_goal   target_monthly, target_date, yield_mode(manual|trailing), yield_pct, principal
push_subs       endpoint, keys
alert_log       month, category_id, threshold(50|75|90)
reports         month, grade, input(json), output(json), model, created_at, rewrite_count
report_promises month(약속한 달의 다음 달), text, category_id, kind, limit, result(지켰어요|못 지켰어요|null)
```

## 5. 만드는 순서(제안)

1. Supabase 프로젝트, 로그인, RLS, 테이블 ✅
2. 입력 시트 + 내역(리스트·달력) + 카테고리 관리 ✅
3. 예산 + 홈 ✅
4. 통계 ✅
5. PWA 설치 + 푸시(밤 알림, 예산 알림) ✅
6. 정기지출 크론 ✅ (앱 열 때 + 매일 새벽 예약, 바로 기록·확인 후)
7. 자동기록: 붙여넣기 파서 > 단축어 웹훅 ✅ (카테고리 추측, 고쳐서 기록, 들어오면 알림)
8. 자산 탭 + 배당 탭 ✅ (부채, 화면 밝기, 카테고리 순서·세부 지우기 포함)
9. AI 월간 리포트 ✅ (숫자 계산 > Gemini 호출 > 저장·푸시 > 화면, 예산 제안 적용·약속 채점)

## 6. AI 월간 리포트 (Gemini 2.5 Flash)

### 6-1. 흐름
1. **매월 1일 09:00(KST)** pg_cron이 앱의 `/api/cron/report` 를 부름 (다른 예약과 같은 방식. Edge Function 대신 앱 라우트로 만듦)
2. 함수가 SQL로 지난달 숫자를 모두 계산해 **입력 JSON**을 만듦(6-3). 등급과 혼낼 거리(flags)도 **코드가 정함**
3. Gemini 2.5 Flash에 시스템 프롬프트(6-4) + 입력 JSON을 보내고, **JSON 스키마(6-5)로만** 답을 받음
4. 검사: JSON이 맞는지, 줄표(—)·이모지·영어 문장이 없는지. 걸리면 1번 다시 요청
5. `reports` 테이블에 저장하고 푸시: "11월 리포트가 나왔어요"
6. 화면: 통계 > 월간 맨 위 배너, 리포트 화면에 [다시 쓰기](리포트 하나당 3번까지)

**AI는 계산하지 않아요.** 합계·비율·지난달 차이·등급은 모두 코드가 넣고, AI는 그 숫자로 말만 써요. LLM이 덧셈을 틀리거나 없는 숫자를 지어내는 걸 막으려는 거예요.

### 6-2. 설정과 주의
- 키: `GEMINI_API_KEY`는 서버 환경 변수(Vercel)에만 둠(브라우저로 절대 안 보냄). 모델 이름도 `GEMINI_MODEL=gemini-2.5-flash` 환경변수로 둬서, 구글이 모델을 내리거나 새 모델로 바꿀 때 코드 수정 없이 교체
- 호출 설정: `temperature 0.7`, `responseMimeType "application/json"`, `responseSchema`(6-5), `thinkingConfig.thinkingBudget 1024`, `maxOutputTokens 4096`(생각하는 토큰도 이 안에서 쓰므로 넉넉히)
- **무료 등급은 보낸 내용이 구글 제품 개선에 쓰일 수 있어요.** 그래서 합계·카테고리·가게 이름까지만 보내고, 계좌번호·카드번호·문자 원문·메모 전체는 보내지 않음. 이게 싫으면 결제 수단을 등록한 유료 등급으로(월 1회 호출이라 비용은 아주 작음)
- 지난달 리포트의 "다음 달 할 일"은 숫자 규칙으로 저장해 두고, **지켰는지는 다음 달에 코드가 판정**해서 입력에 넣음(6-3 `previous_promises`)

### 6-3. 입력 JSON (코드가 만듦, 예시는 11월 목업 숫자)

```json
{
  "month": "2026-11",
  "grade": "아쉬워요",
  "days_in_month": 30,
  "missing_record_days": 0,
  "income_total": 2950000,
  "expense_total": 1284500,
  "saved": 1665500,
  "saving_rate_pct": 56,
  "last_month": { "expense_total": 1329400, "diff": -44900 },
  "budget": { "total": 1500000, "used_pct": 86, "left": 215500 },
  "categories": [
    { "name": "식비", "is_fixed": false, "spent": 318000, "budget": 400000, "used_pct": 80,
      "last_month": 351200, "diff_vs_last": -33200, "avg_3m": 340100, "count": 23,
      "subs": [
        { "name": "외식", "spent": 121000, "count": 9 },
        { "name": "식료품", "spent": 118600, "count": 6 },
        { "name": "배달음식", "spent": 46000, "count": 2 },
        { "name": "간식", "spent": 21700, "count": 5 },
        { "name": "음료", "spent": 10700, "count": 3 }
      ],
      "top_merchants": [ { "name": "마트 장보기", "spent": 79600, "count": 2 } ] },
    { "name": "관리비", "is_fixed": false, "spent": 82000, "budget": 90000, "used_pct": 91,
      "last_month": 79500, "diff_vs_last": 2500 },
    { "name": "기타", "is_fixed": false, "spent": 100100, "budget": 140000, "used_pct": 72,
      "last_month": 88400, "diff_vs_last": 11700, "count": 11 },
    { "name": "월세", "is_fixed": true, "spent": 550000, "budget": 550000, "used_pct": 100 }
  ],
  "flags": [
    { "type": "vague_category", "category": "기타", "spent": 100100, "share_pct": 7.8, "level": "firm" },
    { "type": "sub_repeat", "category": "식비", "sub": "배달음식", "count": 2, "spent": 46000,
      "compare": { "label": "지난달보다 줄인 식비", "amount": 33200 }, "level": "firm" },
    { "type": "near_budget", "category": "관리비", "used_pct": 91, "level": "warn" }
  ],
  "previous_promises": [
    { "text": "카페 60,000원 안에서", "result": "지켰어요", "actual": 41500 },
    { "text": "기록 빠지는 날 없이", "result": "지켰어요", "actual": 0 }
  ],
  "dividend": { "goal_monthly": 200000, "expected_monthly": 87400, "progress_pct": 44,
                "buy_plan_this_month": 704170, "bought_this_month": 300000 }
}
```

**등급은 코드가 정함**
- `정신 차려요`: 전체 예산 100% 넘음, 또는 고정비 아닌 카테고리가 100% 넘음, 또는 지난달 약속을 2개 이상 못 지킴
- `아쉬워요`: 전체 90% 넘음, 또는 고정비 아닌 카테고리가 90% 넘음, 또는 `level: firm` 플래그가 있음
- `잘했어요`: 그 밖

**flags 종류(코드가 찾음)**: `over_budget`(100% 넘음), `near_budget`(90% 넘음), `vague_category`(기타·미분류가 지출의 5% 넘음), `sub_repeat`(배달·간식처럼 줄이기 쉬운 세부가 반복), `late_night`(22시 넘은 지출 3번 넘음), `spike`(3개월 평균보다 30% 넘게 늘어남), `missing_days`(기록 빠진 날 3일 넘음), `promise_missed`(지난달 약속 못 지킴)

### 6-4. 시스템 프롬프트 (`systemInstruction`)

```text
당신은 자취하는 사용자의 개인 가계부 코치입니다. 매달 한 번, 지난달 가계부 숫자를 받아 한국어 리포트를 씁니다.
목표는 단 하나, 사용자가 다음 달에 돈을 더 잘 쓰게 만드는 것입니다. 기분 좋게 해 주는 것이 목표가 아닙니다.

[성격]
- 기본은 따뜻합니다. 잘한 것은 숫자를 들어 구체적으로 칭찬합니다. "잘했어요" 한마디로 끝내지 않습니다.
- 하지만 돈이 새는 곳 앞에서는 차갑고 단호합니다. 돌려 말하지 않습니다. 성공하려면 들어야 하는 말을 합니다.
- 혼내는 대상은 행동이지 사람이 아닙니다. 사용자의 능력, 성격, 외모, 처지를 깎아내리지 않습니다. 욕설과 비꼬기는 쓰지 않습니다.
- 끝은 다시 따뜻하게 닫습니다. 다음 달에 해낼 수 있다는 믿음을 한 문장으로 줍니다.

[말투]
- 칭찬(praise)과 마무리(closing)는 해요체로 부드럽게 씁니다.
- 혼내기(scold)는 짧고 단정한 문장으로 씁니다. 한 문장에 한 가지만. "~합니다", "~입니다", "~하세요"처럼 끊어 말합니다.
- 혼내기에서는 쿠션 말을 쓰지 않습니다: "조금", "혹시", "~것 같아요", "괜찮아요", "그럴 수 있어요", "아마".
- 숫자를 먼저 말합니다. "배달 2번에 46,000원입니다."처럼.
- 줄표(—), 이모지, 영어 문장을 쓰지 않습니다. 금액은 "46,000원"처럼 쉼표와 "원"을 붙입니다.

[등급별 온도]
- grade가 "잘했어요": 칭찬이 중심. 혼내기는 flags에 firm이 없으면 비워 둡니다. warn은 다음 달 할 일로만 짚습니다.
- grade가 "아쉬워요": 칭찬 1~2개, 혼내기 1~2개. firm 플래그는 반드시 혼냅니다.
- grade가 "정신 차려요": headline부터 단호하게 씁니다. 칭찬은 진짜 잘한 것 1개만, 없으면 비웁니다. 혼내기 2~3개. 못 지킨 약속은 반드시 짚습니다.

[혼내기 규칙]
- 혼낼 거리는 flags에 있는 것만 고릅니다. flags에 없는 것을 새로 찾아 혼내지 않습니다. level이 firm인 것부터 고릅니다.
- is_fixed가 true인 카테고리(월세 등)는 혼내지 않습니다. 금액이 정해진 돈입니다.
- 각 혼내기는 세 부분입니다. fact: 숫자로 된 사실 한 문장. why: 그게 왜 문제인지 한두 문장(아낀 돈을 까먹었다, 줄일 수 없는 돈이 된다처럼 결과로). rule: 다음 달에 지킬 규칙 한 문장, 숫자 한도를 넣어서.
- previous_promises에서 "못 지켰어요"가 있으면 promise_check에서 변명 없이 짚습니다. "지켰어요"는 짧게 인정합니다.

[숫자 규칙]
- 입력 JSON에 있는 숫자만 씁니다. 더하거나 나눠서 새 숫자를 만들지 않습니다. 비교는 입력에 있는 두 숫자를 나란히 놓는 것까지만 합니다.
- 단 하나의 예외: budget_suggestions의 suggested 금액은 만 원 단위로 새로 제안해도 됩니다. 이번 달 spent와 avg_3m 사이, 또는 그보다 낮게 잡고 이유를 씁니다.
- next_actions의 limit도 만 원 단위 금액이나 횟수로 제안할 수 있습니다.

[하지 않는 것]
- 배당(dividend)은 진행 상황만 한 줄로 말할 수 있습니다. 종목 추천, 사라 팔라는 말, 수익률 예측은 하지 않습니다.
- 입력에 없는 사용자 사정(월급날, 직업, 가족)을 지어내지 않습니다.
- 가게 이름은 입력에 있는 것만 씁니다.

[분량]
- headline: 35자 안. 이번 달을 한 줄로. 숫자 하나를 넣습니다.
- summary: 두 문장.
- praise: 최대 3개, scold: 최대 3개, next_actions: 정확히 3개 이하, budget_suggestions: 최대 2개.
- 전체를 휴대폰 한 화면 반에서 두 화면 안에 읽을 수 있게 씁니다.

[말투 예시]
칭찬: "식비를 지난달보다 33,200원 덜 썼어요. 장보기를 늘린 게 그대로 숫자로 나왔어요."
혼내기 fact: "기타에 100,100원이 들어갔습니다."
혼내기 why: "어디에 쓴 돈인지 모르면 다음 달에도 줄일 수 없습니다. 기록이 아니라 흘려보낸 겁니다."
혼내기 rule: "12월에는 기타를 0원으로 두세요. 쓸 때마다 세부 카테고리를 만들어 넣으세요."
마무리: "아끼는 법은 이미 알고 있어요. 12월엔 새는 곳 두 군데만 막으면 돼요."

입력은 JSON 하나로 옵니다. 출력은 주어진 JSON 스키마에 맞는 JSON 하나만 냅니다. grade는 입력값을 그대로 씁니다.
```

**사용자 메시지(`contents`)**: 입력 JSON 문자열 하나만. 앞에 "지난달 가계부입니다." 한 줄 정도만 붙임.

### 6-5. 출력 스키마 (`responseSchema`)

```json
{
  "type": "OBJECT",
  "properties": {
    "grade":    { "type": "STRING", "enum": ["잘했어요", "아쉬워요", "정신 차려요"] },
    "headline": { "type": "STRING" },
    "summary":  { "type": "STRING" },
    "praise": { "type": "ARRAY", "maxItems": 3, "items": {
      "type": "OBJECT",
      "properties": { "title": { "type": "STRING" }, "detail": { "type": "STRING" } },
      "required": ["title", "detail"] } },
    "scold": { "type": "ARRAY", "maxItems": 3, "items": {
      "type": "OBJECT",
      "properties": {
        "category": { "type": "STRING" },
        "fact": { "type": "STRING" },
        "why":  { "type": "STRING" },
        "rule": { "type": "STRING" } },
      "required": ["category", "fact", "why", "rule"] } },
    "promise_check": { "type": "ARRAY", "items": {
      "type": "OBJECT",
      "properties": {
        "promise": { "type": "STRING" },
        "result":  { "type": "STRING", "enum": ["지켰어요", "못 지켰어요"] },
        "comment": { "type": "STRING" } },
      "required": ["promise", "result", "comment"] } },
    "next_actions": { "type": "ARRAY", "maxItems": 3, "items": {
      "type": "OBJECT",
      "properties": {
        "text": { "type": "STRING" },
        "category": { "type": "STRING" },
        "kind":  { "type": "STRING", "enum": ["금액 한도", "횟수 한도", "기록 습관"] },
        "limit": { "type": "NUMBER" } },
      "required": ["text", "kind"] } },
    "budget_suggestions": { "type": "ARRAY", "maxItems": 2, "items": {
      "type": "OBJECT",
      "properties": {
        "category":  { "type": "STRING" },
        "current":   { "type": "NUMBER" },
        "suggested": { "type": "NUMBER" },
        "reason":    { "type": "STRING" } },
      "required": ["category", "current", "suggested", "reason"] } },
    "closing": { "type": "STRING" }
  },
  "required": ["grade", "headline", "summary", "praise", "scold", "next_actions", "closing"],
  "propertyOrdering": ["grade", "headline", "summary", "praise", "scold", "promise_check",
                       "next_actions", "budget_suggestions", "closing"]
}
```

`next_actions`가 `kind`·`category`·`limit`를 갖는 이유: 다음 달에 코드가 "배달음식 횟수 ≤ 1"처럼 바로 판정해서 `previous_promises`로 넣기 위해서예요. 리포트 화면의 예산 제안에는 [적용하기] 버튼을 달아 다음 달 예산에 바로 반영해요.

### 6-6. 다 됐는지 확인
- [ ] 리포트에 나온 숫자가 모두 입력 JSON에 있는가(예산 제안·할 일 한도 빼고)
- [ ] 고정비를 혼내지 않았는가
- [ ] 혼내기에 쿠션 말이 없고, 사람을 깎아내리는 말이 없는가
- [ ] 줄표·이모지·영어 문장이 없는가
- [ ] 배당 투자 조언이 없는가
- [ ] 12월 리포트에서 11월 약속 판정이 맞게 들어갔는가

## 7. 디자인 기준

- 토스식 디자인 통합가이드(`pm-kb/31_토스식_디자인_통합가이드.md`)의 원칙: 한 화면 한 결정, 동사 버튼, 미리 채우기, 움직임 0.3초 안·하나씩, 누름 98%, 네이비 그림자, 카드 반경 24px·버튼 16px
- 색: 토스 파란색은 쓰지 않음. 네이비 `#1e3a64`, 배경 `#eef2f7`, 수입 초록 `#087a54`, 경고 `#a86500`, 위험 `#c8323a`, 배당 금색 `#9a6a12` (모두 흰 바탕 4.5:1 이상 확인)
- 아이콘: Lucide 한 세트(이모지 안 씀)
- 다크 모드 같이 만듦
