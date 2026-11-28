import type { Account, ProductType } from "./types";

export const PRODUCT_LABEL: Record<ProductType, string> = { deposit: "예금", saving: "적금", bond: "채권" };
export const PRODUCT_TYPES: [ProductType, string][] = [["deposit", "예금"], ["saving", "적금"], ["bond", "채권"]];

/** 일반과세 15.4% (이자소득세 14% + 지방소득세 1.4%) */
export const TAX_NORMAL = 15.4;

const toDate = (s: string | null) => (s ? new Date(`${s}T00:00`) : null);
/** 날 수로 세어 가장 가까운 개월로 맞춘다 (5년 만기를 59개월로 세지 않도록) */
const monthsBetween = (a: Date, b: Date) =>
  Math.max(1, Math.round((b.getTime() - a.getTime()) / 86400000 / 30.4375));

export type Plan = {
  months: number;        // 가입일부터 만기까지 개월
  principal: number;     // 만기까지 넣는 원금 (적금은 매달 × 개월)
  interest: number;      // 세금 떼기 전 이자
  tax: number;           // 이자에 붙는 세금
  net: number;           // 만기에 손에 들어오는 돈 (세금 뺀 것)
  daysLeft: number;      // 만기까지 남은 날. 지났으면 0
  overdue: boolean;      // 만기가 지났는지
};

/**
 * 만기에 받을 돈을 단리로 계산한다.
 * - 예금·채권: 원금 × 이율 × 기간
 * - 적금: 매달 넣은 돈이 남은 개월만큼만 이자를 받는다 (월 이율 × n(n+1)/2)
 * 실제 은행 계산과 1원 단위로는 다를 수 있다.
 */
export function productPlan(acc: Pick<Account, "product_type" | "rate_pct" | "started_on" | "maturity_on" | "monthly_amount" | "tax_pct">, balance: number): Plan | null {
  const start = toDate(acc.started_on);
  const end = toDate(acc.maturity_on);
  const rate = Number(acc.rate_pct ?? 0);
  if (!end || rate <= 0) return null;

  const months = Math.max(1, start ? monthsBetween(start, end) : 12);
  const monthly = Number(acc.monthly_amount ?? 0);
  const saving = acc.product_type === "saving" && monthly > 0;

  const principal = saving ? monthly * months : balance;
  const interest = saving
    ? monthly * (rate / 100 / 12) * ((months * (months + 1)) / 2)
    : principal * (rate / 100) * (months / 12);

  const tax = interest * (Number(acc.tax_pct ?? TAX_NORMAL) / 100);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const msLeft = end.getTime() - today.getTime();

  return {
    months,
    principal,
    interest,
    tax,
    net: principal + interest - tax,
    daysLeft: Math.max(0, Math.ceil(msLeft / 86400000)),
    overdue: msLeft < 0,
  };
}

/** "D-42" / "오늘 만기" / "만기 지났어요" */
export function maturityLabel(plan: Plan) {
  if (plan.overdue) return "만기 지났어요";
  if (plan.daysLeft === 0) return "오늘 만기";
  return `D-${plan.daysLeft}`;
}

export const dateLabel = (s: string | null) => {
  const d = toDate(s);
  return d ? `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일` : "";
};
