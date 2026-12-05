import { addMonths, monthKey } from "./format";
import type { RecurringRule } from "./recurring";
import type { Category } from "./types";

/** 관리비 화면에서 몇 달치를 돌아볼지 */
export const UTIL_MONTHS = 6;

/** 이번 달까지 UTIL_MONTHS 개의 달 (오래된 것부터) */
export function utilMonths(now = new Date()): string[] {
  const cur = monthKey(now);
  return Array.from({ length: UTIL_MONTHS }, (_, i) => addMonths(cur, i - (UTIL_MONTHS - 1)));
}

/** 관리비 계산에 쓰는 기록 한 줄 (lib/data 의 useUtilityTx 가 준다) */
export type UtilTx = { amount: number; occurred_at: string; memo: string | null; category_id: string | null };

/** 묶음 안의 한 항목. 정기지출 규칙 하나가 곧 한 항목이다 */
export type UtilRow = {
  rule: RecurringRule;
  /** 규칙에 걸린 카테고리 (세부가 있으면 세부) */
  cat: Category | null;
  name: string;
  icon: string;
  color: string;
  /** 금액이 달마다 다른 항목 (확인 후 기록) */
  varies: boolean;
  /** 정기지출에 적어 둔 금액 */
  planned: number;
  /** 달마다 실제로 나간 돈 (오래된 달부터, utilMonths 와 같은 차례) */
  months: number[];
  /** 이번 달 실제로 나간 돈 */
  now: number;
  /** 지난달 실제로 나간 돈 */
  prev: number;
  /** 이번 달 기록이 있는지. 없으면 planned 를 '예정'으로 보여 준다 */
  recorded: boolean;
  /** 화면에 보여 줄 금액. 기록이 있으면 실제, 없으면 예정 */
  amount: number;
  /** 예정 금액을 지난달 낸 돈에서 잡았는지 (달마다 다른 항목) */
  guessed: boolean;
};

export type UtilGroup = {
  top: Category;
  rows: UtilRow[];
  /** 이번 달에 이 묶음으로 나가는 돈 (기록 + 아직 안 나온 것의 예정) */
  amount: number;
  /** 지난달에 실제로 나간 돈 */
  prev: number;
};

export type Utility = {
  groups: UtilGroup[];
  months: string[];
  /** 이번 달 관리비 전체 */
  amount: number;
  prev: number;
  /** 달마다 전체가 얼마였는지 (오래된 달부터). 이번 달은 아직 다 안 나왔을 수 있다 */
  totals: number[];
  /** 이번 달 것이 모두 기록됐는지. 아니면 평균에서 이번 달을 뺀다 */
  complete: boolean;
};

/** 관리비 묶음에 드는 카테고리 id 모두 (큰 것 + 그 세부) */
export function utilCatIds(cats: Category[] | undefined) {
  if (!cats) return [];
  const tops = new Set(cats.filter((c) => !c.parent_id && c.is_utility).map((c) => c.id));
  return cats.filter((c) => tops.has(c.id) || (c.parent_id && tops.has(c.parent_id))).map((c) => c.id);
}

/** 이 카테고리의 큰 카테고리 id */
const topId = (c: Category) => c.parent_id ?? c.id;

/**
 * 규칙이 만든 기록을 골라낸다.
 * 정기지출은 규칙의 카테고리와 메모를 그대로 적으므로 둘로 맞춘다.
 * 한 카테고리에 규칙이 하나뿐이면 메모가 달라도 그 카테고리 기록을 모두 센다.
 */
function pickTx(txs: UtilTx[], rule: RecurringRule, alone: boolean) {
  const memo = (rule.memo ?? "").trim();
  return txs.filter((t) => {
    if (t.category_id !== rule.category_id) return false;
    if (alone || !memo) return true;
    return (t.memo ?? "").trim() === memo;
  });
}

const sumOf = (txs: UtilTx[], month: string) =>
  txs.reduce((s, t) => (monthKey(new Date(t.occurred_at)) === month ? s + t.amount : s), 0);

/**
 * 정기지출 규칙과 기록을 관리비 묶음으로 짠다.
 * 묶음은 is_utility 로 표시해 둔 큰 카테고리(공과금·통신·구독)이고,
 * 금액은 정기지출에 적어 둔 값이 아니라 실제로 나간 돈에서 센다.
 */
export function buildUtility(
  cats: Category[] | undefined,
  rules: RecurringRule[] | undefined,
  txs: UtilTx[] | undefined,
  now = new Date(),
): Utility {
  const months = utilMonths(now);
  const empty: Utility = { groups: [], months, amount: 0, prev: 0, totals: months.map(() => 0), complete: false };
  if (!cats || !rules) return empty;

  const byId = new Map(cats.map((c) => [c.id, c]));
  const tops = cats.filter((c) => !c.parent_id && c.is_utility);
  if (!tops.length) return empty;

  const list = txs ?? [];
  const live = rules.filter((r) => r.active && r.kind === "expense" && r.category_id);
  // 같은 카테고리에 규칙이 하나뿐이면 메모를 따지지 않아도 된다
  const perCat = new Map<string, number>();
  for (const r of live) perCat.set(r.category_id!, (perCat.get(r.category_id!) ?? 0) + 1);

  const groups: UtilGroup[] = [];
  for (const top of tops) {
    const mine = live.filter((r) => {
      const c = byId.get(r.category_id!);
      return c && topId(c) === top.id;
    });
    if (!mine.length) continue;

    const rows: UtilRow[] = mine.map((rule) => {
      const cat = byId.get(rule.category_id!) ?? null;
      const mineTx = pickTx(list, rule, (perCat.get(rule.category_id!) ?? 0) <= 1);
      const byMonth = months.map((m) => sumOf(mineTx, m));
      const nowAmt = byMonth[byMonth.length - 1];
      const prevAmt = byMonth[byMonth.length - 2] ?? 0;
      const recorded = nowAmt > 0;
      // 달마다 다른 항목은 정기지출에 적어 둔 값이 오래됐을 수 있다. 지난달 낸 돈으로 잡는 게 가깝다
      const guessed = !recorded && rule.mode === "confirm" && prevAmt > 0;
      return {
        rule,
        cat,
        name: rule.memo?.trim() || cat?.name || top.name,
        icon: cat?.icon ?? top.icon,
        color: cat?.color ?? top.color,
        varies: rule.mode === "confirm",
        planned: rule.amount,
        months: byMonth,
        now: nowAmt,
        prev: prevAmt,
        recorded,
        guessed,
        amount: recorded ? nowAmt : guessed ? prevAmt : rule.amount,
      };
    });
    rows.sort((a, b) => (a.cat?.sort ?? 99) - (b.cat?.sort ?? 99)
      || a.rule.day_of_month - b.rule.day_of_month
      || a.name.localeCompare(b.name, "ko"));

    groups.push({
      top,
      rows,
      amount: rows.reduce((s, r) => s + r.amount, 0),
      prev: rows.reduce((s, r) => s + r.prev, 0),
    });
  }
  groups.sort((a, b) => a.top.sort - b.top.sort);

  return {
    groups,
    months,
    amount: groups.reduce((s, g) => s + g.amount, 0),
    prev: groups.reduce((s, g) => s + g.prev, 0),
    totals: months.map((_, i) => groups.reduce((s, g) => s + g.rows.reduce((t, r) => t + r.months[i], 0), 0)),
    complete: groups.every((g) => g.rows.every((r) => r.recorded)),
  };
}

/** 평균·가장 많았던 달·가장 적었던 달. 기록이 있는 달만 센다 */
export function spanOf(months: string[], values: number[]) {
  const seen = values.map((v, i) => ({ month: months[i], v })).filter((x) => x.v > 0);
  if (!seen.length) return null;
  const avg = seen.reduce((s, x) => s + x.v, 0) / seen.length;
  const hi = seen.reduce((a, b) => (b.v > a.v ? b : a));
  const lo = seen.reduce((a, b) => (b.v < a.v ? b : a));
  return { avg, hi, lo, count: seen.length };
}

/** 늘 같아야 하는 항목인데 값이 바뀌었으면 얼마나 바뀌었는지 */
export function priceChange(row: UtilRow) {
  if (row.varies) return null;
  const seen = row.months.map((v, i) => ({ i, v })).filter((x) => x.v > 0);
  if (seen.length < 2) return null;
  const last = seen[seen.length - 1];
  const before = [...seen].reverse().find((x) => x.v !== last.v);
  if (!before) return null;
  // 바뀐 뒤로 계속 그 값이어야 '오른 것'이다 (한 달 많이 낸 것과 구분)
  const after = seen.filter((x) => x.i > before.i);
  if (after.some((x) => x.v !== last.v)) return null;
  return { from: before.v, to: last.v, diff: last.v - before.v, atIndex: after[0].i };
}
