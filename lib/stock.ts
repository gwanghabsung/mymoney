import type { Holding, PayFreq, Trade } from "./types";

export const CURRENCY_LABEL: Record<Holding["currency"], string> = { KRW: "원", USD: "달러" };
/** 달러 종목을 원으로 바꿀 때 쓰는 기본 환율. 설정에서 고칠 수 있다 */
export const USD_KRW_DEFAULT = 1400;

export type Stat = {
  rate: number;        // 1주 값을 원으로 바꾸는 배수
  cost: number;        // 투자한 돈 (원)
  value: number;       // 지금 평가금액 (원)
  priceGain: number;   // 매매차익 (원)
  pricePct: number;    // 매매차익률 %
  dividend: number;    // 받은 배당 모두 (원)
  dividendPct: number; // 투자한 돈 대비 받은 배당 %
  totalGain: number;   // 배당까지 넣은 실제 이득 (원)
  totalPct: number;    // 실제 수익률 %
  realized: number;    // 팔아서 실제로 번 돈 (원)
  priced: boolean;     // 지금 가격을 적어 두었는지
};

/** 종목 하나의 성적. dividend 는 이 종목으로 받은 배당 합계(원) */
export function holdingStat(h: Holding, dividend: number, usdKrw = USD_KRW_DEFAULT): Stat {
  const rate = h.currency === "USD" ? usdKrw : 1;
  const cost = h.shares * h.avg_price * rate;
  const priced = h.current_price != null && h.current_price > 0;
  const value = priced ? h.shares * Number(h.current_price) * rate : cost;
  const priceGain = value - cost;
  const got = dividend + Number(h.dividend_manual ?? 0);
  const realized = Number(h.realized ?? 0) * rate;
  const totalGain = priceGain + got + realized;
  return {
    rate,
    cost,
    value,
    priceGain,
    pricePct: cost > 0 ? (priceGain / cost) * 100 : 0,
    dividend: got,
    dividendPct: cost > 0 ? (got / cost) * 100 : 0,
    totalGain,
    totalPct: cost > 0 ? (totalGain / cost) * 100 : 0,
    realized,
    priced,
  };
}

/** "SCHD 배당" 처럼 낱말로 들어 있는지. 'KO' 가 'KOREA' 에 걸리지 않게 앞뒤를 본다 */
function hasToken(hay: string, token: string) {
  const edge = (c: string | undefined) => !c || !/[A-Z0-9]/.test(c);
  for (let i = hay.indexOf(token); i >= 0; i = hay.indexOf(token, i + 1)) {
    if (edge(hay[i - 1]) && edge(hay[i + token.length])) return true;
  }
  return false;
}

/**
 * 배당 기록이 이 종목 것인지.
 * 기록할 때 종목을 골랐으면 그게 먼저고, 안 골랐으면 문자에서 읽은 ticker 나 메모로 짐작한다.
 */
export function matchesHolding(h: Holding, r: { memo: string | null; ticker: string | null; holding_id?: string | null }) {
  if (r.holding_id) return r.holding_id === h.id;
  const t = (h.ticker ?? "").trim().toUpperCase();
  if (t) {
    if ((r.ticker ?? "").trim().toUpperCase() === t) return true;
    if (hasToken((r.memo ?? "").toUpperCase(), t)) return true;
  }
  const name = h.name.trim();
  return name.length >= 2 && (r.memo ?? "").includes(name);
}

/** 퍼센트를 "+12.3%" 처럼. 작은 값도 뭉개지 않게 소수 한 자리 */
export const pctLabel = (v: number) => `${v > 0 ? "+" : v < 0 ? "-" : ""}${Math.abs(v).toFixed(1)}%`;
export const signLabel = (v: number) => (v > 0 ? "+" : v < 0 ? "-" : "");

/** 한 종목의 매매 기록을 날짜순으로 보고, 언제부터 들고 있는지 센다 */
export function tradeStat(trades: Trade[]) {
  const sorted = trades.slice().sort((a, b) => (a.traded_on < b.traded_on ? -1 : a.traded_on > b.traded_on ? 1 : 0));
  const buys = sorted.filter((t) => t.kind === "buy");
  const sells = sorted.filter((t) => t.kind === "sell");
  const firstBuy = buys[0]?.traded_on ?? null;
  const lastOn = sorted[sorted.length - 1]?.traded_on ?? null;
  const days = firstBuy ? Math.max(0, Math.round((Date.now() - new Date(`${firstBuy}T00:00:00`).getTime()) / 86400000)) : 0;
  return { sorted, buys, sells, firstBuy, lastOn, days, count: sorted.length };
}

/** "2026년 3월 4일" 처럼. 올해면 해를 뺀다 */
export function tradeDate(iso: string) {
  const d = new Date(`${iso}T00:00:00`);
  const thisYear = d.getFullYear() === new Date().getFullYear();
  return `${thisYear ? "" : `${d.getFullYear()}년 `}${d.getMonth() + 1}월 ${d.getDate()}일`;
}

/** 들고 있던 기간을 "1년 2개월" 처럼 */
export function heldLabel(days: number) {
  if (days < 31) return `${days}일째`;
  const months = Math.round(days / 30.4375);
  if (months < 12) return `${months}개월째`;
  const y = Math.floor(months / 12);
  const m = months % 12;
  return m ? `${y}년 ${m}개월째` : `${y}년째`;
}

/**
 * 산 날부터 지금까지 그 돈이 묶여 있던 양 (원·년).
 * 주식 대신 예금에 넣었다면 그 돈이 얼마나 일했을지 재는 값이라, 판 건 빼지 않고 산 것만 센다.
 */
export function exposureOf(trades: Trade[], rate: number, now = Date.now()) {
  return trades.reduce((sum, t) => {
    if (t.kind !== "buy") return sum;
    const days = Math.max(0, (now - new Date(`${t.traded_on}T00:00:00`).getTime()) / 86400000);
    return sum + (t.shares * t.price + t.fee) * rate * (days / 365);
  }, 0);
}

/** 배당 주기와 1년에 몇 번 주는지 */
export const PAY_FREQ: { key: PayFreq; label: string; perYear: number }[] = [
  { key: "weekly", label: "매주", perYear: 52 },
  { key: "monthly", label: "매달", perYear: 12 },
  { key: "quarterly", label: "분기", perYear: 4 },
  { key: "semiannual", label: "반년", perYear: 2 },
  { key: "annual", label: "해마다", perYear: 1 },
];
export const perYearOf = (f: PayFreq | null | undefined) => PAY_FREQ.find((x) => x.key === f)?.perYear ?? 0;
export const freqLabel = (f: PayFreq | null | undefined) => PAY_FREQ.find((x) => x.key === f)?.label ?? "";

/** 종목에 적어 둔 배당으로 본 1년치 (원). 주기나 금액을 안 적었으면 0 */
export function plannedYear(h: Holding, usdKrw = USD_KRW_DEFAULT) {
  const n = perYearOf(h.pay_freq);
  if (!h.is_dividend || !n || !h.dps) return 0;
  return h.shares * Number(h.dps) * n * (h.currency === "USD" ? usdKrw : 1);
}

/** 지금 가격 대비 연 배당률 %. 지금 가격이 없으면 평단으로 본다 */
export function plannedYieldPct(h: Holding) {
  const n = perYearOf(h.pay_freq);
  const price = Number(h.current_price ?? 0) || h.avg_price;
  if (!h.is_dividend || !n || !h.dps || price <= 0) return 0;
  return ((Number(h.dps) * n) / price) * 100;
}
