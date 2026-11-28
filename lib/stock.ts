import type { Holding } from "./types";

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
  const totalGain = priceGain + got;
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

/** 배당 기록이 이 종목 것인지. 문자에서 읽은 ticker 나 메모에 적힌 종목명·티커로 맞춰 본다 */
export function matchesHolding(h: Holding, r: { memo: string | null; ticker: string | null }) {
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
