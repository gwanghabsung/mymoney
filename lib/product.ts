import type { Account, ProductType } from "./types";

export const PRODUCT_LABEL: Record<ProductType, string> = { deposit: "예금", saving: "적금", bond: "채권", rp: "RP" };
export const PRODUCT_TYPES: [ProductType, string][] = [["deposit", "예금"], ["saving", "적금"], ["bond", "채권"], ["rp", "RP"]];

/**
 * RP 는 맡긴 게 아니라 사고파는 것이라 말이 다르다.
 * 늘어난 돈은 '이자'가 아니라 '매매 차익', 끝내는 건 '만기·해지'가 아니라 '판매'.
 */
export const isRp = (t: ProductType | null | undefined) => t === "rp";
export const GAIN_WORD = (t: ProductType | null | undefined) => (isRp(t) ? "매매 차익" : "이자");
export const GOT_WORD = (t: ProductType | null | undefined) => (isRp(t) ? "판 금액" : "받은 돈");
export const END_WORD = (t: ProductType | null | undefined) => (isRp(t) ? "판 날" : "끝난 날");
export const FINISH_WORD = (t: ProductType | null | undefined) => (isRp(t) ? "판매로 끝내기" : "만기·해지로 끝내기");

/** 일반과세 15.4% (이자소득세 14% + 지방소득세 1.4%) */
export const TAX_NORMAL = 15.4;
/** 한국 기준금리. 바뀌면 상품 기록 화면에서 고칠 수 있다 (2026년 11월 3.25%) */
export const BASE_RATE_DEFAULT = 3.25;

const toDate = (s: string | null) => (s ? new Date(`${s}T00:00`) : null);
/** 날 수로 세어 가장 가까운 개월로 맞춘다 (5년 만기를 59개월로 세지 않도록) */
const monthsBetween = (a: Date, b: Date) =>
  Math.max(1, Math.round((b.getTime() - a.getTime()) / 86400000 / 30.4375));

export type Plan = {
  months: number;        // 가입일부터 만기까지 개월
  exposure: number;      // 원금이 실제로 일한 양 (원·년). 적금은 매달 넣으니 예금의 절반쯤 된다
  principal: number;     // 만기까지 넣는 원금 (적금은 매달 × 개월)
  interest: number;      // 세금 떼기 전 이자
  tax: number;           // 이자에 붙는 세금
  net: number;           // 만기에 손에 들어오는 돈 (세금 뺀 것)
  daysLeft: number;      // 만기까지 남은 날. 지났으면 0
  overdue: boolean;      // 만기가 지났는지
  open: boolean;         // 임의형(만기 없음). 오늘까지 붙은 것으로 센다
};

/**
 * 만기에 받을 돈을 단리로 계산한다.
 * - 예금·채권: 원금 × 이율 × 기간
 * - 적금: 매달 넣은 돈이 남은 개월만큼만 이자를 받는다 (월 이율 × n(n+1)/2)
 * 실제 은행 계산과 1원 단위로는 다를 수 있다.
 */
export function productPlan(acc: Pick<Account, "product_type" | "rate_pct" | "started_on" | "maturity_on" | "monthly_amount" | "open_ended" | "tax_pct">, balance: number): Plan | null {
  const start = toDate(acc.started_on);
  const rate = Number(acc.rate_pct ?? 0);
  if (rate <= 0) return null;

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const open = !!acc.open_ended;
  // 임의형은 만기가 없으니 "오늘 팔면" 을 기준으로 센다
  const end = open ? today : toDate(acc.maturity_on);
  if (!end) return null;

  const monthly = Number(acc.monthly_amount ?? 0);
  const saving = acc.product_type === "saving" && monthly > 0;

  let months: number;
  let principal: number;
  let interest: number;
  let exposure: number;

  if (open) {
    // 가입한 날부터 오늘까지 날 수로 센다 (며칠만 맡겨도 그만큼)
    const days = start ? Math.max(0, (today.getTime() - start.getTime()) / 86400000) : 0;
    months = Math.max(0, Math.round(days / 30.4375));
    principal = balance;
    exposure = principal * (days / 365);
    interest = exposure * (rate / 100);
  } else {
    months = Math.max(1, start ? monthsBetween(start, end) : 12);
    principal = saving ? monthly * months : balance;
    exposure = saving ? (monthly * ((months * (months + 1)) / 2)) / 12 : principal * (months / 12);
    interest = saving
      ? monthly * (rate / 100 / 12) * ((months * (months + 1)) / 2)
      : principal * (rate / 100) * (months / 12);
  }

  const tax = interest * (Number(acc.tax_pct ?? TAX_NORMAL) / 100);
  const msLeft = end.getTime() - today.getTime();

  return {
    months,
    exposure,
    principal,
    interest,
    tax,
    net: principal + interest - tax,
    daysLeft: open ? 0 : Math.max(0, Math.ceil(msLeft / 86400000)),
    overdue: !open && msLeft < 0,
    open,
  };
}

/** "D-42" / "오늘 만기" / "만기 지났어요" / "임의형" */
export function maturityLabel(plan: Plan) {
  if (plan.open) return "임의형";
  if (plan.overdue) return "만기 지났어요";
  if (plan.daysLeft === 0) return "오늘 만기";
  return `D-${plan.daysLeft}`;
}

export const dateLabel = (s: string | null) => {
  const d = toDate(s);
  return d ? `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일` : "";
};

/** 같은 돈을 기준금리 예금(일반과세)에 두었다면 손에 들어왔을 이자 */
export const baseInterestOf = (exposure: number, baseRatePct: number) =>
  exposure * (baseRatePct / 100) * (1 - TAX_NORMAL / 100);

export type Result = {
  months: number;        // 가입일부터 끝난 날까지 개월
  principal: number;     // 실제로 넣은 돈 모두
  interest: number;      // 실제로 손에 들어온 이자
  got: number;           // 실제로 받은 돈 (원금 + 이자)
  exposure: number;      // 원금이 일한 양 (원·년)
  realRate: number;      // 연 환산 실제 이율 %
  statedRate: number;    // 가입할 때 적어 둔 연 이율 % (세금 떼기 전)
  statedNet: number;     // 적어 둔 이율에서 세금을 뗀 연 이율 %. 실제 이율과 이걸 견줘야 맞다
  baseInterest: number;  // 기준금리에 두었다면 받았을 이자 (세금 뗀 뒤)
  gain: number;          // 기준금리보다 더 번 돈. 마이너스면 덜 번 것
};

/**
 * 끝낸 상품의 실제 성적. 실제 받은 이자를 적어 두면 연 환산 실제 이율과
 * 기준금리에 그냥 두었을 때와의 차이(기회비용)를 낸다.
 * 적금은 매달 넣어 원금이 일한 기간이 짧으므로, 그 양(원·년)으로 나눠 연 이율로 환산한다.
 */
export function productResult(
  acc: Pick<Account, "product_type" | "rate_pct" | "started_on" | "maturity_on" | "monthly_amount" | "open_ended" | "tax_pct" | "closed_on" | "closed_amount" | "closed_principal" | "closed_interest">,
  baseRatePct = BASE_RATE_DEFAULT,
): Result | null {
  const start = toDate(acc.started_on);
  const end = toDate(acc.closed_on) ?? toDate(acc.maturity_on);
  if (!end) return null;

  const got = Number(acc.closed_amount ?? 0);
  const months = Math.max(1, start ? monthsBetween(start, end) : 12);
  const monthly = Number(acc.monthly_amount ?? 0);
  const saving = acc.product_type === "saving" && monthly > 0;

  // 원금과 이자 중 하나만 적어도 나머지는 받은 돈에서 끌어낸다
  let principal = Number(acc.closed_principal ?? 0);
  let interest = Number(acc.closed_interest ?? 0);
  if (!principal && interest) principal = got - interest;
  if (!principal && saving) principal = monthly * months;
  if (!interest && principal) interest = got - principal;
  if (principal <= 0 || !Number.isFinite(interest)) return null;

  // 임의형은 날 수로 센다. 2주 맡긴 것을 한 달로 세면 수익률이 반으로 보인다
  const days = start ? Math.max(0, (end.getTime() - start.getTime()) / 86400000) : months * 30.4375;
  const exposure = acc.open_ended
    ? principal * (days / 365)
    : saving
      ? (monthly * ((months * (months + 1)) / 2)) / 12
      : principal * (months / 12);
  const baseInterest = baseInterestOf(exposure, baseRatePct);

  return {
    months,
    principal,
    interest,
    got: got || principal + interest,
    exposure,
    realRate: exposure > 0 ? (interest / exposure) * 100 : 0,
    statedRate: Number(acc.rate_pct ?? 0),
    statedNet: Number(acc.rate_pct ?? 0) * (1 - Number(acc.tax_pct ?? TAX_NORMAL) / 100),
    baseInterest,
    gain: interest - baseInterest,
  };
}
