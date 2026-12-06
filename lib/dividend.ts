import { addMonths, monthKey } from "./format";
import type { Category, DividendGoal, Holding, Trade } from "./types";

/** 배당 카테고리(큰 카테고리와 그 세부)를 찾는다. 목표에서 고른 게 없으면 이름이 "배당금"인 수입 카테고리. */
export function dividendCats(cats: Category[] | undefined, goal: DividendGoal | null | undefined) {
  const list = cats ?? [];
  const top = (goal?.category_id && list.find((c) => c.id === goal.category_id && !c.parent_id))
    ?? list.find((c) => c.kind === "income" && !c.parent_id && c.name === "배당금");
  if (!top) return { top: null, ids: [] as string[] };
  return { top, ids: [top.id, ...list.filter((c) => c.parent_id === top.id).map((c) => c.id)] };
}

/** 배당 기록 중 이 계산에 필요한 것만 */
export type DivTxLite = { amount: number; amount_usd?: number | null; occurred_at: string };

/**
 * 배당 한 건을 원으로 센다.
 * 달러로 들어온 배당은 적어 둔 달러를 '지금' 환율로 센다. 원금과 1년치 계획도 지금 환율로 세니,
 * 그래야 배당률이 같은 자로 재어진다. 가계부 쪽(계좌 잔액·수입 합계)은 들어온 날 환율로 넣은
 * amount 를 그대로 쓴다.
 */
export const divWon = (r: DivTxLite, usdRate: number) =>
  (r.amount_usd == null ? r.amount : Math.round(Number(r.amount_usd) * usdRate));

export type DivPeriod = {
  /** "2026-11" 또는 "2026" */
  key: string;
  amount: number;
  /** 그 기간의 투자 원금 (해는 그 해 달들의 평균) */
  principal: number;
  /** 원금 대비 그 기간 배당률 (%). 원금을 모르면 null */
  pct: number | null;
  /** 열두 달을 다 못 채운 해면 그 달 수 (연별에서만) */
  soFar?: number;
};

export type DivHistory = {
  /** 받은 달만, 최근 것부터 */
  months: DivPeriod[];
  /** 받은 해만, 최근 것부터 */
  years: DivPeriod[];
  /** 매매 기록으로 달마다 원금을 되짚었는지. 아니면 지금 원금을 계속 썼다 */
  tracked: boolean;
};

const mOf = (iso: string) => iso.slice(0, 7);

function monthsFrom(first: string, last: string) {
  const out: string[] = [];
  for (let m = first; m <= last; m = addMonths(m, 1)) out.push(m);
  return out;
}

/**
 * 달 끝마다 그 종목들에 넣어 둔 돈이 얼마였는지 되짚는다.
 * 평균단가로 훑어서, 판 몫은 그만큼 원금에서 뺀다. 평가금액이 아니라 '넣은 돈'이다.
 */
function principalByMonth(rate: Map<string, number>, trades: Trade[], months: string[]) {
  const asc = trades.filter((t) => rate.has(t.holding_id))
    .slice().sort((a, b) => (a.traded_on < b.traded_on ? -1 : a.traded_on > b.traded_on ? 1 : 0));
  const pos = new Map<string, { qty: number; cost: number }>();
  const out = new Map<string, number>();
  let i = 0;
  for (const m of months) {
    while (i < asc.length && mOf(asc[i].traded_on) <= m) {
      const t = asc[i++];
      const p = pos.get(t.holding_id) ?? { qty: 0, cost: 0 };
      if (t.kind === "buy") {
        p.qty += t.shares;
        p.cost += t.shares * t.price + t.fee;
      } else {
        const avg = p.qty > 0 ? p.cost / p.qty : 0;
        p.qty = Math.max(0, p.qty - t.shares);
        p.cost = Math.max(0, p.cost - avg * t.shares);
      }
      pos.set(t.holding_id, p);
    }
    let sum = 0;
    for (const [id, p] of pos) sum += p.cost * (rate.get(id) ?? 1);
    out.set(m, sum);
  }
  return out;
}

/**
 * 받은 배당을 달·해로 묶고, 그때 원금에 견줘 배당률을 낸다.
 * fallback 은 매매 기록이 없을 때 쓸 지금 원금.
 */
export function buildDividendHistory(
  rows: DivTxLite[], holdings: Holding[], trades: Trade[], usdRate: number, now: Date, fallback: number,
): DivHistory {
  const got = new Map<string, number>();
  for (const r of rows) {
    const m = monthKey(new Date(r.occurred_at));
    got.set(m, (got.get(m) ?? 0) + divWon(r, usdRate));
  }
  if (!got.size) return { months: [], years: [], tracked: false };

  const rate = new Map(holdings.map((h) => [h.id, h.currency === "USD" ? usdRate : 1]));
  const nowCost = holdings.reduce((s, h) => s + h.shares * h.avg_price * (rate.get(h.id) ?? 1), 0);
  const base = nowCost > 0 ? nowCost : fallback;
  const tracked = trades.some((t) => rate.has(t.holding_id));

  const thisMonth = monthKey(now);
  const first = [...got.keys()].sort()[0];
  const span = monthsFrom(first < thisMonth ? first : thisMonth, thisMonth);
  const walked = tracked ? principalByMonth(rate, trades, span) : null;
  // 매매 기록이 없으면 지금 원금을 계속 쓴다. 되짚은 값이 0 인 달은 그때 산 게 없다는 뜻이라 그대로 둔다.
  const principalAt = (m: string) => (walked ? walked.get(m) ?? 0 : base);
  const rateOf = (amount: number, principal: number) => (principal > 0 ? (amount / principal) * 100 : null);

  const months: DivPeriod[] = span
    .filter((m) => (got.get(m) ?? 0) > 0)
    .map((m) => {
      const amount = got.get(m) ?? 0;
      const principal = principalAt(m);
      return { key: m, amount, principal, pct: rateOf(amount, principal) };
    })
    .reverse();

  const years: DivPeriod[] = [...new Set(span.map((m) => m.slice(0, 4)))]
    .map((y) => {
      const mine = span.filter((m) => m.startsWith(y));
      const amount = mine.reduce((s, m) => s + (got.get(m) ?? 0), 0);
      const paid = mine.map(principalAt).filter((v) => v > 0);
      const principal = paid.length ? paid.reduce((s, v) => s + v, 0) / paid.length : 0;
      // 첫 해도 올해도 열두 달이 아니다. 몇 달치인지 밝혀야 배당률을 견줄 수 있다
      return { key: y, amount, principal, pct: rateOf(amount, principal), soFar: mine.length < 12 ? mine.length : undefined };
    })
    .filter((p) => p.amount > 0)
    .reverse();

  return { months, years, tracked };
}
