"use client";

import { useState } from "react";
import {
  deleteHolding, deleteTrade, saveHolding, saveSettings, saveTrade, useAccounts, useCategories, useDividendGoal,
  useDividendTx, useHoldings, useSettings, useTrades,
} from "@/lib/data";
import { divWon, dividendCats } from "@/lib/dividend";
import { dateKey, josa, onlyDigits, won } from "@/lib/format";
import { BASE_RATE_DEFAULT, TAX_NORMAL, baseInterestOf } from "@/lib/product";
import {
  CURRENCY_LABEL, PAY_FREQ, USD_KRW_DEFAULT, exposureOf, heldLabel, holdingStat, matchesHolding, pctLabel,
  freqLabel, perYearOf, plannedYear, plannedYieldPct, tradeDate, tradeStat,
} from "@/lib/stock";
import type { Stat } from "@/lib/stock";
import type { AssetGroup, Holding, PayFreq, Trade } from "@/lib/types";
import { Icon, IconTile } from "../Icon";
import { Seg, Sheet, Skeleton, Switch, useBusy, useToast } from "../ui";
import { BackBar } from "./Settings";

const sharesLabel = (v: number) => v.toLocaleString("ko-KR", { maximumFractionDigits: 4 });
const priceLabel = (v: number, cur: Holding["currency"]) =>
  cur === "USD" ? `$${v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : `${won(v)}원`;
const signed = (v: number) => `${v >= 0 ? "+" : "-"}${won(Math.abs(v))}원`;
const tone = (v: number) => (v > 0 ? "inc" : v < 0 ? "danger" : "");

type SortKey = "name" | "value" | "priceGain" | "dividend" | "totalGain";
/** 표 머리에 놓는 칸. 누르면 그 칸으로 줄을 세운다 */
const SORTS: [key: SortKey, label: string][] = [
  ["name", "종목"], ["value", "평가금액"], ["priceGain", "매매차익"], ["dividend", "받은 배당"], ["totalGain", "실제 이득"],
];
const valueFor = (st: Stat, key: SortKey) =>
  key === "value" ? st.value : key === "priceGain" ? st.priceGain : key === "dividend" ? st.dividend : st.totalGain;
/** 큰 것부터 → 작은 것부터 → 원래 차례 */
const nextSort = (cur: { key: SortKey; dir: 1 | -1 } | null, key: SortKey) =>
  cur?.key !== key ? { key, dir: -1 as const } : cur.dir === -1 ? { key, dir: 1 as const } : null;

/** 주식·ETF를 종목별로 적고, 매매차익에 받은 배당까지 더해 실제로 얼마 벌었는지 본다 */
export function Stocks() {
  const { data: acc } = useAccounts();
  const { data: holdings } = useHoldings();
  const { data: trades } = useTrades();
  const { data: cats } = useCategories();
  const { data: goal } = useDividendGoal();
  const { data: s } = useSettings();
  const { ids: divIds } = dividendCats(cats, goal);
  const { data: divTx } = useDividendTx(divIds);
  const [editing, setEditing] = useState<{ id?: string } | null>(null);
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 } | null>(null);

  if (!acc || !holdings) {
    return <main className="page"><BackBar title="주식 기록" href="/assets" /><Skeleton h={180} /><Skeleton h={240} /></main>;
  }

  const usd = Number(s?.usd_krw ?? USD_KRW_DEFAULT);
  const stockGroups = acc.groups.filter((g) => g.is_stock);
  const mine = holdings.filter((h) => !h.hidden);
  const rows = divTx ?? [];
  const allTrades = trades ?? [];

  // 매매와 배당 기록을 종목별로 한 번만 묶는다 (종목마다 전체를 훑지 않게)
  const tradesBy = new Map<string, typeof allTrades>();
  for (const t of allTrades) {
    const got = tradesBy.get(t.holding_id);
    if (got) got.push(t); else tradesBy.set(t.holding_id, [t]);
  }
  const divBy = new Map<string, typeof rows>();
  for (const r of rows) {
    const h = mine.find((x) => matchesHolding(x, r));
    if (!h) continue;
    const got = divBy.get(h.id);
    if (got) got.push(r); else divBy.set(h.id, [r]);
  }

  const items = mine.map((h) => {
    const matched = divBy.get(h.id) ?? [];
    return {
      h,
      matched,
      plan: plannedYear(h, usd),
      // 달러 배당은 지금 환율로 센다. 평가금액도 지금 환율이라 그래야 배당률이 맞는다
      stat: holdingStat(h, matched.reduce((t, r) => t + divWon(r, usd), 0), usd),
      tr: tradeStat(tradesBy.get(h.id) ?? []),
    };
  });

  const cost = items.reduce((t, x) => t + x.stat.cost, 0);
  const value = items.reduce((t, x) => t + x.stat.value, 0);
  const priceGain = value - cost;
  const dividend = items.reduce((t, x) => t + x.stat.dividend, 0);
  const realized = items.reduce((t, x) => t + x.stat.realized, 0);
  const totalGain = priceGain + dividend + realized;
  const sorted = sort
    ? items.slice().sort((a, b) => sort.dir * (sort.key === "name"
      ? a.h.name.localeCompare(b.h.name, "ko")
      : valueFor(a.stat, sort.key) - valueFor(b.stat, sort.key)))
    : items;
  const sells = items.reduce((t, x) => t + x.tr.sells.length, 0);
  const hasUsd = mine.some((h) => h.currency === "USD");

  // 주식 대신 기준금리 예금에 뒀다면: 산 날부터 지금까지 묶여 있던 만큼으로 잰다
  const base = Number(s?.base_rate_pct ?? BASE_RATE_DEFAULT);
  const exposure = items.reduce((t, x) => t + exposureOf(x.tr.sorted, x.stat.rate), 0);
  const baseInterest = baseInterestOf(exposure, base);
  const edge = totalGain - baseInterest;
  const realRate = exposure > 0 ? (totalGain / exposure) * 100 : 0;
  const baseNet = base * (1 - TAX_NORMAL / 100);
  // 시트는 늘 최신 종목을 본다 (매매를 적으면 주수·평단이 바로 바뀌게)
  const open = editing?.id ? items.find((x) => x.h.id === editing.id) : undefined;

  return (
    <main className="page wide">
      <BackBar title="주식 기록" href="/assets" />

      {stockGroups.length === 0 && (
        <section className="card" style={{ background: "var(--warn-soft)", boxShadow: "none" }}>
          <p style={{ fontSize: 14, fontWeight: 700, color: "var(--warn)" }}>먼저 종목으로 기록할 그룹을 정해 주세요</p>
          <p className="cap" style={{ marginTop: 6, lineHeight: 1.6 }}>
            자산 탭에서 주식 그룹을 열고 기록 방식을 <b>종목</b>으로 바꾸면 돼요.
          </p>
        </section>
      )}

      {mine.length === 0 ? (
        <section className="card">
          <p className="empty" style={{ padding: "32px 8px", lineHeight: 1.7 }}>
            아직 적어 둔 종목이 없어요.<br />언제 몇 주를 얼마에 샀는지 적으면 수익률을 내 드려요.
          </p>
        </section>
      ) : (
        <>
          <div className="cols">
            <div className="col">
              <section className="card">
                <p className="cap">종목 {mine.length}개 평가금액</p>
                <p className="big num">{won(value)}원</p>
                <p className={`cap num ${tone(totalGain)}`} style={{ marginTop: 8, fontWeight: 600 }}>
                  배당까지 {signed(totalGain)} {cost > 0 && `(${pctLabel(totalGain ? (totalGain / cost) * 100 : 0)})`}
                </p>
                <div className="hr" />
                <div className="plan-row num"><span className="k">투자한 돈</span><span className="v">{won(cost)}원</span></div>
                <div className="plan-row num"><span className="k">매매차익</span>
                  <span className={`v ${tone(priceGain)}`}>{signed(priceGain)} {cost > 0 && `(${pctLabel((priceGain / cost) * 100)})`}</span>
                </div>
                <div className="plan-row num"><span className="k">받은 배당</span>
                  <span className={`v ${dividend > 0 ? "gold" : ""}`}>{dividend > 0 ? `+${won(dividend)}원` : "없어요"}</span>
                </div>
                {realized !== 0 && (
                  <div className="plan-row num"><span className="k">팔아서 번 돈</span>
                    <span className={`v ${tone(realized)}`}>{signed(realized)}</span>
                  </div>
                )}
                <div className="plan-row num hi" style={{ borderTop: "1px solid var(--line)", marginTop: 4, paddingTop: 10 }}>
                  <span className="k">실제 이득</span>
                  <span className={`v ${tone(totalGain)}`} style={{ fontSize: 17, fontWeight: 700 }}>{signed(totalGain)}</span>
                </div>
              </section>
            </div>

            <div className="col">
              <section className="card">
                <p className="cap">기준금리 {base}% 예금과 견주면</p>
                <p className={`big num ${tone(edge)}`}>{signed(edge)}</p>
                <p className="cap-s" style={{ marginTop: 8, lineHeight: 1.6 }}>
                  {edge >= 0 ? "주식이 그만큼 나아요." : "예금에 뒀으면 그만큼 나았어요."} 같은 돈을 산 날부터 지금까지 예금에 묶어 뒀다고 치고 쟀어요.
                </p>
                <div className="hr" />
                <div className="plan-row num"><span className="k">기준금리로 받았을 이자</span>
                  <span className="v">+{won(baseInterest)}원 <span className="cap-s">(세금 뗀 뒤)</span></span>
                </div>
                <div className="plan-row num"><span className="k">주식으로 번 돈</span>
                  <span className={`v ${tone(totalGain)}`}>{signed(totalGain)}</span>
                </div>
                <div className="plan-row num"><span className="k">연 환산으로 보면</span>
                  <span className={`v ${tone(realRate)}`}>연 {realRate.toFixed(1)}% <span className="faint">vs {baseNet.toFixed(2)}%</span></span>
                </div>
              </section>

              {sells > 0 && (
                <section className="card">
                  <p className="cap">팔아서 번 돈</p>
                  <p className={`big num ${tone(realized)}`}>{signed(realized)}</p>
                  <p className="cap-s" style={{ marginTop: 8, lineHeight: 1.6 }}>
                    {sells}번 팔았어요. 판 값과 그때 평단의 차이를 모은 금액이라, 지금 들고 있는 몫의 매매차익과는 따로 세요.
                  </p>
                </section>
              )}
              {hasUsd && <UsdRate usd={usd} saved={s?.usd_krw != null} />}
            </div>
          </div>

          <div className="sec-head"><h2>종목</h2><span className="cap">누르면 매수·매도를 적을 수 있어요</span></div>
          <div className="chips wrap mobile-only" style={{ margin: "0 0 10px" }}>
            {SORTS.map(([key, label]) => (
              <button key={key} type="button" className={`chip soft${sort?.key === key ? " on" : ""}`}
                aria-pressed={sort?.key === key} onClick={() => setSort(nextSort(sort, key))}>
                {label}{sort?.key === key && <Icon name={sort.dir === -1 ? "chevron-down" : "chevron-up"} />}
              </button>
            ))}
          </div>
          <section className="card tight hold-tbl">
            <div className="hold-head">
              {SORTS.map(([key, label]) => (
                <button key={key} type="button" className={`h-sort${sort?.key === key ? " on" : ""}`}
                  aria-label={`${label}로 정렬`} onClick={() => setSort(nextSort(sort, key))}>
                  {label}{sort?.key === key && <Icon name={sort.dir === -1 ? "chevron-down" : "chevron-up"} />}
                </button>
              ))}
            </div>
            {sorted.map(({ h, stat, tr, plan }) => {
              const g = acc.groups.find((x) => x.id === h.group_id);
              return (
                <button key={h.id} type="button" className="hold-row" onClick={() => setEditing({ id: h.id })}>
                  <span className="h-name">
                    <IconTile name={g?.icon ?? "trending-up"} color={g?.color ?? "#3f6b8a"} small />
                    <span className="h-id">
                      <b>{h.name}{h.ticker ? ` · ${h.ticker}` : ""}</b>
                      <small className="num">
                        {sharesLabel(h.shares)}주 · 평단 {priceLabel(h.avg_price, h.currency)}
                        {tr.firstBuy ? ` · ${heldLabel(tr.days)}` : ""}
                      </small>
                    </span>
                    {h.is_dividend && <span className="pill mute">배당</span>}
                  </span>

                  <span className="h-c" data-k="평가금액">
                    <span className="h-v num"><b>{won(stat.value)}원</b><small>투자 {won(stat.cost)}원</small></span>
                  </span>

                  <span className="h-c" data-k="매매차익">
                    <span className="h-v num">
                      {stat.priced
                        ? <><b className={tone(stat.priceGain)}>{signed(stat.priceGain)}</b><small>{pctLabel(stat.pricePct)}</small></>
                        : <><b className="faint">—</b><small>지금 가격 적기</small></>}
                    </span>
                  </span>

                  <span className="h-c" data-k="받은 배당">
                    <span className="h-v num">
                      {stat.dividend > 0
                        ? <><b className="gold">+{won(stat.dividend)}원</b><small>{pctLabel(stat.dividendPct)}</small></>
                        : plan > 0
                          ? <><b className="faint">—</b><small>예상 월 {won(plan / 12)}원</small></>
                          : <><b className="faint">—</b>{h.is_dividend && <small>아직 없어요</small>}</>}
                    </span>
                  </span>

                  <span className="h-c" data-k="실제 이득">
                    <span className="h-v num">
                      <b className={tone(stat.totalGain)} style={{ fontSize: 16 }}>{signed(stat.totalGain)}</b>
                      {stat.cost > 0 && <small>{pctLabel(stat.totalPct)}</small>}
                    </span>
                  </span>
                </button>
              );
            })}
          </section>
        </>
      )}

      <div className="narrow-center">
        <button type="button" className="btn l primary" onClick={() => setEditing({})}><Icon name="plus" />종목 추가</button>
        <p className="cap-s center" style={{ marginTop: 10, lineHeight: 1.6 }}>
          배당은 배당금으로 기록한 수입에서 종목별로 모아요.<br />
          종목 평가금액은 순자산에 들어가요. 증권사 계좌도 따로 만들었다면 아직 안 산 예수금만 남겨 두세요.
        </p>
      </div>

      <Sheet open={!!editing} onClose={() => setEditing(null)} label="종목">
        {editing && (open
          ? <HoldingSheet key={open.h.id} h={open.h} groups={acc.groups} usd={usd}
              trades={allTrades.filter((t) => t.holding_id === open.h.id)} matched={open.matched.length}
              onDone={() => setEditing(null)} />
          : <HoldingForm key="new" groups={acc.groups} count={holdings.length} usd={usd} onDone={() => setEditing(null)} />)}
      </Sheet>
    </main>
  );
}

// ───────── 종목 하나: 매매 기록이 중심 ─────────

function HoldingSheet({ h, groups, usd, trades, matched, onDone }: {
  h: Holding; groups: AssetGroup[]; usd: number; trades: Trade[]; matched: number; onDone: () => void;
}) {
  const [view, setView] = useState<"list" | "info">("list");
  const [trade, setTrade] = useState<{ t?: Trade; kind: Trade["kind"] } | null>(null);
  const tr = tradeStat(trades);
  const rate = h.currency === "USD" ? usd : 1;

  if (view === "info") {
    return <HoldingForm h={h} groups={groups} count={0} usd={usd} onDone={onDone} onBack={() => setView("list")} />;
  }

  if (trade) {
    return (
      <TradeForm key={trade.t?.id ?? trade.kind} h={h} t={trade.t} kind={trade.kind} usd={usd}
        onBack={() => setTrade(null)} />
    );
  }

  return (
    <div>
      <p className="mid">{h.name}{h.ticker ? ` · ${h.ticker}` : ""}</p>
      <p className="cap num" style={{ marginTop: 4 }}>
        {sharesLabel(h.shares)}주 · 평단 {priceLabel(h.avg_price, h.currency)}
        {tr.firstBuy ? ` · ${tradeDate(tr.firstBuy)}부터 ${heldLabel(tr.days)}` : ""}
      </p>

      <div style={{ display: "flex", gap: 8, marginTop: 16 }}>
        <button type="button" className="btn l primary" style={{ flex: 1 }} onClick={() => setTrade({ kind: "buy" })}>
          <Icon name="plus" />매수 적기
        </button>
        <button type="button" className="btn l soft" style={{ flex: 1 }} onClick={() => setTrade({ kind: "sell" })} disabled={h.shares <= 0}>
          매도 적기
        </button>
      </div>

      <p className="lbl">매매 기록</p>
      {tr.sorted.length === 0 ? (
        <p className="empty" style={{ padding: "20px 0" }}>아직 없어요. 산 날을 적으면 평단을 내 드려요.</p>
      ) : (
        <div className="trade-list">
          {tr.sorted.slice().reverse().map((t) => (
            <button key={t.id} type="button" className="trade-row" onClick={() => setTrade({ t, kind: t.kind })}>
              <span className={`pill ${t.kind === "buy" ? "brand" : "mute"}`}>{t.kind === "buy" ? "매수" : "매도"}</span>
              <span className="main">
                <span className="t num">{sharesLabel(t.shares)}주 × {priceLabel(t.price, h.currency)}</span>
                <span className="s">{tradeDate(t.traded_on)}{t.memo ? ` · ${t.memo}` : ""}</span>
              </span>
              <span className="amt num">{won(t.shares * t.price * rate)}원</span>
            </button>
          ))}
        </div>
      )}

      {h.realized !== 0 && (
        <p className="cap-s num" style={{ marginTop: 10 }}>
          팔아서 번 돈 {signed(h.realized * rate)} · 평단과의 차이를 모은 금액이에요
        </p>
      )}
      {h.is_dividend && plannedYear(h, usd) > 0 && (
        <p className="cap-s num" style={{ marginTop: 10, lineHeight: 1.55 }}>
          {freqLabel(h.pay_freq)} 1주당 {priceLabel(Number(h.dps), h.currency)} · 예상 월 {won(plannedYear(h, usd) / 12)}원
          {" "}· 연 배당률 {plannedYieldPct(h).toFixed(2)}%
        </p>
      )}
      {h.is_dividend && (
        <p className="cap-s" style={{ marginTop: 8, lineHeight: 1.55 }}>
          배당 기록 {matched}건을 이 종목으로 봤어요
          {h.ticker ? ` · 메모나 문자에서 ${h.ticker}를 찾아 모아요` : " · 티커를 적으면 저절로 모여요"}
        </p>
      )}

      <button type="button" className="btn l soft" style={{ marginTop: 16 }} onClick={() => setView("info")}>
        <Icon name="pencil" />종목 정보 고치기
      </button>
    </div>
  );
}

// ───────── 매수·매도 한 건 ─────────

function TradeForm({ h, t, kind, usd, onBack }: {
  h: Holding; t?: Trade; kind: Trade["kind"]; usd: number; onBack: () => void;
}) {
  const [on, setOn] = useState(t?.traded_on ?? dateKey(new Date()));
  const [shares, setShares] = useState(t ? sharesLabel(t.shares) : "");
  const [price, setPrice] = useState(t ? String(t.price) : h.current_price != null ? String(h.current_price) : "");
  const [fee, setFee] = useState(t?.fee ? String(t.fee) : "");
  const [memo, setMemo] = useState(t?.memo ?? "");
  const [removing, setRemoving] = useState(false);
  const { run, busy } = useBusy();
  const toast = useToast();

  const num = (v: string) => Number(v.replace(/[^\d.]/g, "")) || 0;
  const dec = (v: string) => v.replace(/[^\d.]/g, "").slice(0, 14);
  const rate = h.currency === "USD" ? usd : 1;
  const unit = CURRENCY_LABEL[h.currency];
  const word = kind === "buy" ? "매수" : "매도";
  const amount = (num(shares) * num(price) + (kind === "buy" ? num(fee) : -num(fee))) * rate;

  async function save() {
    if (num(shares) <= 0) { toast("몇 주인지 적어 주세요"); return; }
    if (num(price) <= 0) { toast("1주에 얼마였는지 적어 주세요"); return; }
    if (kind === "sell" && num(shares) > h.shares + Number(t?.shares ?? 0) + 1e-9) {
      toast(`가진 ${sharesLabel(h.shares)}주보다 많이 팔 수는 없어요`); return;
    }
    const ok = await run(() => saveTrade({
      id: t?.id, holding_id: h.id, kind, traded_on: on,
      shares: num(shares), price: num(price), fee: num(fee), memo: memo.trim() || null,
    }));
    if (ok) { toast(t ? "고쳤어요" : `${word}를 적었어요`); onBack(); }
  }

  async function remove() {
    if (!removing) { setRemoving(true); return; }
    const ok = await run(() => deleteTrade(t!.id), "지우지 못했어요");
    if (ok) { toast("지웠어요"); onBack(); }
  }

  return (
    <div>
      <button type="button" className="link-btn" style={{ marginTop: 0, marginBottom: 10, justifyContent: "flex-start" }} onClick={onBack}>
        <Icon name="chevron-left" />{h.name}
      </button>
      <p className="mid">{t ? `${word} 고치기` : `${word} 적기`}</p>

      <label className="lbl" htmlFor="t-on">{kind === "buy" ? "산 날" : "판 날"}</label>
      <input id="t-on" className="input" type="date" value={on} onChange={(e) => e.target.value && setOn(e.target.value)} />

      <div className="kv-2">
        <div>
          <label className="lbl" htmlFor="t-shares">몇 주</label>
          <input id="t-shares" className="input num" inputMode="decimal" value={shares} placeholder="10" autoFocus
            onChange={(e) => setShares(dec(e.target.value))} />
        </div>
        <div>
          <label className="lbl" htmlFor="t-price">1주에 얼마 ({unit})</label>
          <input id="t-price" className="input num" inputMode="decimal" value={price} placeholder="68000"
            onChange={(e) => setPrice(dec(e.target.value))} />
        </div>
      </div>

      <label className="lbl" htmlFor="t-fee">수수료·세금 ({unit}) <span style={{ color: "var(--ink3)" }}>(없으면 비워 두세요)</span></label>
      <input id="t-fee" className="input num" inputMode="decimal" value={fee} placeholder="0"
        onChange={(e) => setFee(dec(e.target.value))} />

      <label className="lbl" htmlFor="t-memo">메모 <span style={{ color: "var(--ink3)" }}>(안 적어도 돼요)</span></label>
      <input id="t-memo" className="input" value={memo} maxLength={40} onChange={(e) => setMemo(e.target.value)}
        placeholder={kind === "buy" ? "예: 월 적립" : "예: 일부 정리"} />

      <p className="cap-s num" style={{ marginTop: 10, lineHeight: 1.55 }}>
        {kind === "buy" ? "낸 돈" : "받은 돈"} {won(Math.max(0, amount))}원
        {h.currency === "USD" && " (환율로 바꾼 값이에요)"}
        <br />
        {kind === "buy"
          ? "수수료까지 넣어 평단을 다시 내요."
          : "그때 평단과의 차이를 ‘팔아서 번 돈’에 모아요. 남은 주수만 보유로 둬요."}
      </p>

      <button type="button" className="btn primary" style={{ marginTop: 18 }} onClick={save} disabled={busy}>
        {t ? "저장하기" : `${word} 적기`}
      </button>

      {t && (
        <>
          <button type="button" className="btn l soft" style={{ marginTop: 12 }} onClick={remove} disabled={busy}>
            {removing ? "정말 지울게요" : "이 기록 지우기"}
          </button>
          {removing && <p className="cap-s" style={{ marginTop: 8, color: "var(--danger)" }}>보유 주수와 평단을 다시 세요.</p>}
        </>
      )}
    </div>
  );
}

// ───────── 종목 정보 ─────────

function HoldingForm({ h, groups, count, usd, onDone, onBack }: {
  h?: Holding; groups: AssetGroup[]; count: number; usd: number; onDone: () => void; onBack?: () => void;
}) {
  const pickable = groups.filter((g) => g.kind !== "debt" && (g.is_stock || g.id === h?.group_id));
  const [gid, setGid] = useState(h?.group_id ?? pickable[0]?.id ?? null);
  const [name, setName] = useState(h?.name ?? "");
  const [ticker, setTicker] = useState(h?.ticker ?? "");
  const [currency, setCurrency] = useState<Holding["currency"]>(h?.currency ?? "KRW");
  const [cur, setCur] = useState(h?.current_price != null ? String(h.current_price) : "");
  const [isDiv, setIsDiv] = useState(h?.is_dividend ?? false);
  const [freq, setFreq] = useState<PayFreq | null>(h?.pay_freq ?? null);
  const [dps, setDps] = useState(h?.dps ? String(h.dps) : "");
  const [divManual, setDivManual] = useState(h?.dividend_manual ?? 0);
  const [memo, setMemo] = useState(h?.memo ?? "");
  // 새 종목은 첫 매수를 함께 적는다
  const [on, setOn] = useState(dateKey(new Date()));
  const [shares, setShares] = useState("");
  const [avg, setAvg] = useState("");
  const [removing, setRemoving] = useState(false);
  const { run, busy } = useBusy();
  const toast = useToast();

  const num = (v: string) => Number(v.replace(/[^\d.]/g, "")) || 0;
  const dec = (v: string) => v.replace(/[^\d.]/g, "").slice(0, 14);

  async function save() {
    if (!name.trim()) { toast("종목 이름을 적어 주세요"); return; }
    if (!h && num(shares) <= 0) { toast("몇 주 샀는지 적어 주세요"); return; }
    if (!h && num(avg) <= 0) { toast("1주에 얼마였는지 적어 주세요"); return; }
    const price = num(cur);
    const ok = await run(async () => {
      const id = await saveHolding({
        id: h?.id, group_id: gid, name: name.trim(), ticker: ticker.trim().toUpperCase() || null, currency,
        current_price: price || null,
        price_on: price ? (price === Number(h?.current_price) ? h?.price_on ?? dateKey(new Date()) : dateKey(new Date())) : null,
        is_dividend: isDiv, pay_freq: isDiv ? freq : null, dps: isDiv ? num(dps) : 0,
        dividend_manual: isDiv ? divManual : 0, memo: memo.trim() || null,
        ...(h ? {} : { sort: count + 1 }),
      });
      if (!h && id) await saveTrade({ holding_id: id, kind: "buy", traded_on: on, shares: num(shares), price: num(avg) });
    });
    if (ok) {
      toast(h ? "저장했어요" : `${josa(name.trim(), "을", "를")} 추가했어요`);
      onDone();
    }
  }

  async function remove() {
    if (!removing) { setRemoving(true); return; }
    const ok = await run(() => deleteHolding(h!.id), "지우지 못했어요");
    if (ok) { toast("지웠어요"); onDone(); }
  }

  const unit = CURRENCY_LABEL[currency];

  return (
    <div>
      {onBack && (
        <button type="button" className="link-btn" style={{ marginTop: 0, marginBottom: 10, justifyContent: "flex-start" }} onClick={onBack}>
          <Icon name="chevron-left" />돌아가기
        </button>
      )}
      <p className="mid">{h ? `${h.name} 고치기` : "종목 추가"}</p>

      {pickable.length > 1 && (
        <>
          <p className="lbl">어느 그룹인가요?</p>
          <div className="chips wrap">
            {pickable.map((g) => (
              <button key={g.id} type="button" className={`chip soft${g.id === gid ? " on" : ""}`} onClick={() => setGid(g.id)}>{g.name}</button>
            ))}
          </div>
        </>
      )}

      <div className="kv-2">
        <div>
          <label className="lbl" htmlFor="h-name">종목 이름</label>
          <input id="h-name" className="input" value={name} maxLength={20} onChange={(e) => setName(e.target.value)} placeholder="예: 삼성전자" autoFocus={!h} />
        </div>
        <div>
          <label className="lbl" htmlFor="h-ticker">티커 <span style={{ color: "var(--ink3)" }}>(없어도 돼요)</span></label>
          <input id="h-ticker" className="input" value={ticker} maxLength={12} onChange={(e) => setTicker(e.target.value)} placeholder="SCHD" />
        </div>
      </div>

      <p className="lbl">무슨 돈으로 사나요?</p>
      <Seg value={currency} onChange={setCurrency} options={[["KRW", "원"], ["USD", "달러"]]} />

      {!h && (
        <>
          <label className="lbl" htmlFor="h-on">처음 산 날</label>
          <input id="h-on" className="input" type="date" value={on} onChange={(e) => e.target.value && setOn(e.target.value)} />
          <div className="kv-2">
            <div>
              <label className="lbl" htmlFor="h-shares">몇 주</label>
              <input id="h-shares" className="input num" inputMode="decimal" value={shares} placeholder="10"
                onChange={(e) => setShares(dec(e.target.value))} />
            </div>
            <div>
              <label className="lbl" htmlFor="h-avg">1주에 얼마 ({unit})</label>
              <input id="h-avg" className="input num" inputMode="decimal" value={avg} placeholder="68000"
                onChange={(e) => setAvg(dec(e.target.value))} />
            </div>
          </div>
          <p className="cap-s" style={{ marginTop: 8, lineHeight: 1.55 }}>
            나눠 샀다면 일단 한 번만 적고, 만든 뒤에 매수를 더 적으면 평단을 다시 내 드려요.
          </p>
        </>
      )}

      <label className="lbl" htmlFor="h-cur">지금 가격 ({unit}) <span style={{ color: "var(--ink3)" }}>(나중에 적어도 돼요)</span></label>
      <input id="h-cur" className="input num" inputMode="decimal" value={cur} placeholder="74500"
        onChange={(e) => setCur(dec(e.target.value))} />
      <p className="cap-s num" style={{ marginTop: 8, lineHeight: 1.55 }}>
        {h
          ? <>{sharesLabel(h.shares)}주 보유 · 평단 {priceLabel(h.avg_price, h.currency)} · 매매 기록에서 저절로 나온 값이에요</>
          : <>투자한 돈 {won(num(shares) * num(avg) * (currency === "USD" ? usd : 1))}원</>}
        {num(cur) > 0 && h && ` · 평가금액 ${won(h.shares * num(cur) * (currency === "USD" ? usd : 1))}원`}
      </p>

      <div className="row" style={{ paddingTop: 16 }}>
        <span className="main">
          <span className="t" style={{ fontSize: 15 }}>배당을 주는 종목이에요</span>
          <span className="s" style={{ whiteSpace: "normal" }}>받은 배당을 더해 실제로 얼마 벌었는지 내 드려요</span>
        </span>
        <Switch on={isDiv} onChange={setIsDiv} label="배당주" />
      </div>

      {isDiv && (
        <>
          <p className="lbl">얼마나 자주 주나요?</p>
          <div className="chips wrap">
            {PAY_FREQ.map((f) => (
              <button key={f.key} type="button" className={`chip soft${freq === f.key ? " on" : ""}`} aria-pressed={freq === f.key}
                onClick={() => setFreq(freq === f.key ? null : f.key)}>
                {f.label}
              </button>
            ))}
          </div>

          <label className="lbl" htmlFor="h-dps">한 번에 1주당 ({unit}) <span style={{ color: "var(--ink3)" }}>(세금 떼기 전)</span></label>
          <input id="h-dps" className="input num" inputMode="decimal" value={dps} placeholder={currency === "USD" ? "0.25" : "361"}
            onChange={(e) => setDps(dec(e.target.value))} />
          <p className="cap-s num" style={{ marginTop: 8, lineHeight: 1.55 }}>
            {freq && num(dps) > 0
              ? <>1년에 1주당 {priceLabel(num(dps) * perYearOf(freq), currency)}
                {(num(cur) || (h ? h.avg_price : num(avg))) > 0
                  && ` · 연 배당률 ${(((num(dps) * perYearOf(freq)) / (num(cur) || (h ? h.avg_price : num(avg)))) * 100).toFixed(2)}%`}
                {h && h.shares > 0 && ` · 지금 보유로 월 ${won((h.shares * num(dps) * perYearOf(freq) * (currency === "USD" ? usd : 1)) / 12)}원`}
              </>
              : "주기와 1주당 배당금을 적으면 연 배당률과 예상 월 배당을 내 드려요. 배당 탭에서도 써요."}
          </p>

          <label className="lbl" htmlFor="h-divman">가계부에 적기 전에 받은 배당 <span style={{ color: "var(--ink3)" }}>(원)</span></label>
          <input id="h-divman" className="input num" inputMode="numeric" value={divManual ? won(divManual) : ""} placeholder="0"
            onChange={(e) => setDivManual(Math.min(onlyDigits(e.target.value), 9_999_999_999))} />
          <p className="cap-s" style={{ marginTop: 8, lineHeight: 1.55 }}>
            앞으로 받는 배당은 배당금으로 기록하면 저절로 더해져요. 티커를 적어 두면 더 잘 맞아요.
          </p>
        </>
      )}

      <label className="lbl" htmlFor="h-memo">메모 <span style={{ color: "var(--ink3)" }}>(안 적어도 돼요)</span></label>
      <input id="h-memo" className="input" value={memo} maxLength={40} onChange={(e) => setMemo(e.target.value)} placeholder="예: 연금저축 계좌" />

      <button type="button" className="btn primary" style={{ marginTop: 18 }} onClick={save} disabled={busy}>
        {h ? "저장하기" : "종목 추가하기"}
      </button>

      {h && (
        <>
          <button type="button" className="btn l soft" style={{ marginTop: 12 }} onClick={remove} disabled={busy}>
            {removing ? "정말 지울게요" : "이 종목 지우기"}
          </button>
          {removing && <p className="cap-s" style={{ marginTop: 8, color: "var(--danger)" }}>매매 기록도 함께 지워요. 기록해 둔 이체와 배당은 그대로 남아요.</p>}
        </>
      )}
    </div>
  );
}

/** 달러 종목을 원으로 바꿀 환율 */
function UsdRate({ usd, saved }: { usd: number; saved: boolean }) {
  const [open, setOpen] = useState(false);
  const [v, setV] = useState(String(usd));
  const { run, busy } = useBusy();
  const toast = useToast();

  async function save() {
    const n = Number(v);
    if (!Number.isFinite(n) || n < 100 || n > 10000) { toast("환율을 다시 적어 주세요"); return; }
    const ok = await run(() => saveSettings({ usd_krw: n }));
    if (ok) { setOpen(false); toast(`환율을 ${won(n)}원으로 맞췄어요`); }
  }

  return (
    <section className="card">
      {!open ? (
        <>
          <div className="row" style={{ padding: 0 }}>
            <span className="main">
              <span className="t">달러 환율</span>
              <span className="s" style={{ whiteSpace: "normal" }}>달러 종목을 원으로 바꿔 보여 줄 때 써요</span>
            </span>
            <span className="amt num">{won(usd)}원</span>
          </div>
          <button type="button" className="btn m soft" style={{ marginTop: 12 }} onClick={() => setOpen(true)} disabled={!saved}>환율 고치기</button>
        </>
      ) : (
        <>
          <label className="lbl" htmlFor="usd-rate">1달러는 몇 원</label>
          <input id="usd-rate" className="input num" inputMode="decimal" value={v} autoFocus
            onChange={(e) => setV(e.target.value.replace(/[^\d.]/g, "").slice(0, 8))} />
          <div className="duo-btn" style={{ marginTop: 12 }}>
            <button type="button" className="btn l soft" onClick={() => { setV(String(usd)); setOpen(false); }}>그만두기</button>
            <button type="button" className="btn l primary" onClick={save} disabled={busy}>맞추기</button>
          </div>
        </>
      )}
    </section>
  );
}
