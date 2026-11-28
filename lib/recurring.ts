import type { Kind } from "./types";

export type RecurringRule = {
  id: string;
  kind: Kind;
  amount: number;
  category_id: string | null;
  account_id: string | null;
  to_account_id: string | null;
  day_of_month: number;
  mode: "auto" | "confirm";
  memo: string | null;
  active: boolean;
  last_run_on: string | null;
};

const pad = (n: number) => String(n).padStart(2, "0");
export const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** 그 달에 없는 날(2월 31일)은 말일로 민다 */
export function dueInMonth(year: number, month0: number, day: number) {
  const last = new Date(year, month0 + 1, 0).getDate();
  return new Date(year, month0, Math.min(day, last));
}

/** 오늘까지 지나간 가장 가까운 예정일 */
export function lastDue(day: number, today: Date) {
  const thisMonth = dueInMonth(today.getFullYear(), today.getMonth(), day);
  if (thisMonth <= today) return thisMonth;
  return dueInMonth(today.getFullYear(), today.getMonth() - 1, day);
}

/** 오늘 다음으로 올 예정일 */
export function nextDue(day: number, today: Date) {
  const thisMonth = dueInMonth(today.getFullYear(), today.getMonth(), day);
  if (thisMonth > today) return thisMonth;
  return dueInMonth(today.getFullYear(), today.getMonth() + 1, day);
}

/**
 * last_run_on 다음부터 오늘까지 밀린 예정일을 모두 모은다.
 * 오래 안 열어도 빠진 달이 생기지 않게. 한 번에 12번까지만.
 */
export function missedDues(rule: Pick<RecurringRule, "day_of_month" | "last_run_on">, today: Date) {
  const out: Date[] = [];
  const done = rule.last_run_on ?? null;
  let d = lastDue(rule.day_of_month, today);
  for (let i = 0; i < 12; i++) {
    const key = ymd(d);
    if (done && key <= done) break;
    out.unshift(d);
    d = dueInMonth(d.getFullYear(), d.getMonth() - 1, rule.day_of_month);
  }
  return out;
}

export const KIND_LABEL: Record<Kind, string> = { expense: "지출", income: "수입", transfer: "이체" };

/** "3일 뒤" / "오늘" / "내일" */
export function untilLabel(due: Date, today: Date) {
  const days = Math.round((due.getTime() - new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()) / 86400000);
  if (days <= 0) return "오늘";
  if (days === 1) return "내일";
  return `${days}일 뒤`;
}
