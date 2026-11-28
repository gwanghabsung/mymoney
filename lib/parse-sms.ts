/**
 * 카드·은행·증권사 문자와 토스·카톡 알림 글에서 금액·날짜·가게를 뽑아낸다.
 * 완벽하지 않아서 결과는 늘 "확인 대기"로 들어가고, 사람이 보고 고쳐서 기록한다.
 */

export type Parsed = {
  kind: "expense" | "income";
  amount: number;
  merchant: string | null;
  occurredAt: string | null;   // ISO. 못 읽으면 null
  cardHint: string | null;     // "체크카드 1234" 처럼
  ticker: string | null;       // 배당 알림의 종목
  isDividend: boolean;
};

const INCOME_WORDS = ["입금", "급여", "월급", "배당", "이자", "환급", "환불", "지급", "충전완료", "받았"];
const EXPENSE_WORDS = ["승인", "결제", "출금", "사용", "이체", "납부", "자동납부", "청구"];
const NOISE_WORDS = [
  "잔액", "한도", "누적", "총액", "할부", "일시불", "포인트", "적립", "취소", "web발신", "국외",
  "사용가능", "잔여", "합계", "건", "원",
];

const clean = (s: string) => s.replace(/\s+/g, " ").trim();
const toNum = (s: string) => Number(s.replace(/,/g, ""));

/** "잔액 482,300원" 처럼 앞말이 붙은 금액은 거래 금액이 아니다 */
function pickAmount(text: string) {
  const re = /([0-9][0-9,]{2,})\s*원/g;
  let m: RegExpExecArray | null;
  const found: { value: number; before: string }[] = [];
  while ((m = re.exec(text))) {
    found.push({ value: toNum(m[1]), before: text.slice(Math.max(0, m.index - 12), m.index).toLowerCase() });
  }
  if (!found.length) return 0;
  const real = found.filter((f) => !/잔액|한도|누적|사용가능|잔여|합계/.test(f.before));
  return (real[0] ?? found[0]).value;
}

/** "11/28 13:02", "11.28", "2026-11-28 13:02" */
function pickWhen(text: string): string | null {
  const now = new Date();
  const full = text.match(/(20\d{2})[-./](\d{1,2})[-./](\d{1,2})(?:\s+(\d{1,2}):(\d{2}))?/);
  if (full) {
    const [, y, mo, d, h, mi] = full;
    return new Date(Number(y), Number(mo) - 1, Number(d), Number(h ?? 12), Number(mi ?? 0)).toISOString();
  }
  const md = text.match(/(?:^|[^0-9])(\d{1,2})[/.](\d{1,2})(?:\s+(\d{1,2}):(\d{2}))?/);
  if (md) {
    const [, mo, d, h, mi] = md;
    const month = Number(mo), day = Number(d);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      // 12월에 1월 문자가 오면 다음 해로 보지 않고, 미래면 작년으로 본다
      let year = now.getFullYear();
      const guess = new Date(year, month - 1, day, Number(h ?? 12), Number(mi ?? 0));
      if (guess.getTime() - now.getTime() > 7 * 86400000) year -= 1;
      return new Date(year, month - 1, day, Number(h ?? 12), Number(mi ?? 0)).toISOString();
    }
  }
  const only = text.match(/(?:^|[^0-9:])(\d{1,2}):(\d{2})/);
  if (only) {
    const d = new Date(now);
    d.setHours(Number(only[1]), Number(only[2]), 0, 0);
    return d.toISOString();
  }
  return null;
}

function pickCard(text: string) {
  const m = text.match(/(체크카드|신용카드|체크|신용|카드)\s*\(?(\d{4})\)?/);
  if (m) return clean(`${m[1]} ${m[2]}`);
  const bank = text.match(/\[([^\]]{2,12})\]/);
  if (bank && !/web발신/i.test(bank[1])) return clean(bank[1]);
  return null;
}

/** 가게 이름: 숫자·날짜·안내 문구를 지우고 남은 마지막 줄 (카드 문자는 가게가 끝에 온다) */
function pickMerchant(text: string) {
  let t = text
    .replace(/\[[^\]]*\]/g, "\n")                                  // [Web발신], [국민은행]
    .replace(/\([^)]*\)/g, " ")                                    // (세후), (1234)
    .replace(/(잔액|한도|누적|사용가능|잔여|합계)\s*[0-9,]+\s*원/g, " ")
    .replace(/20\d{2}[-./]\d{1,2}[-./]\d{1,2}/g, " ")
    .replace(/\d{1,2}[/.]\d{1,2}/g, " ")
    .replace(/\d{1,2}:\d{2}/g, " ")
    .replace(/[0-9][0-9,]*\s*원/g, " ")
    .replace(/\d{3,}/g, " ");
  for (const w of [...EXPENSE_WORDS, ...INCOME_WORDS, ...NOISE_WORDS, "체크카드", "신용카드", "카드", "증권", "은행", "일시불", "할부", "국내", "해외"]) {
    t = t.split(w).join(" ");
  }
  const lines = t
    .split(/[\n\r]+|\s{2,}/)
    .map(clean)
    .filter((l) => l.length >= 2 && l.length <= 24)
    .filter((l) => !/^[0-9*#\-.,%]+$/.test(l));
  return lines.length ? lines[lines.length - 1] : null;
}

/** 배당 알림의 종목 코드. 한글에 붙은 영문(OO증권)은 거른다 */
function pickTicker(text: string) {
  const m = text.match(/(?:^|[^A-Za-z가-힣])([A-Z]{2,5})(?![A-Za-z가-힣])/);
  return m ? m[1] : null;
}

export function parseSms(raw: string): Parsed | null {
  const text = raw.replace(/ /g, " ").trim();
  if (!text) return null;
  const amount = pickAmount(text);
  if (!amount) return null;

  const isDividend = /배당/.test(text);
  const income = isDividend || INCOME_WORDS.some((w) => text.includes(w));
  const expense = EXPENSE_WORDS.some((w) => text.includes(w));
  const kind: Parsed["kind"] = income && !(expense && !isDividend) ? "income" : expense ? "expense" : income ? "income" : "expense";

  const ticker = isDividend ? pickTicker(text) : null;
  const merchant = pickMerchant(text);

  return {
    kind,
    amount,
    merchant: (isDividend && ticker) || merchant,
    occurredAt: pickWhen(text),
    cardHint: pickCard(text),
    ticker,
    isDividend,
  };
}
