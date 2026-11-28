"use client";

import { useState } from "react";
import {
  deleteHolding, saveHolding, saveSettings, useAccounts, useCategories, useDividendGoal, useDividendTx, useHoldings, useSettings,
} from "@/lib/data";
import { dividendCats } from "@/lib/dividend";
import { dateKey, josa, onlyDigits, won } from "@/lib/format";
import { CURRENCY_LABEL, USD_KRW_DEFAULT, holdingStat, matchesHolding, pctLabel } from "@/lib/stock";
import type { AssetGroup, Holding } from "@/lib/types";
import { Icon, IconTile } from "../Icon";
import { Seg, Sheet, Skeleton, Switch, useBusy, useToast } from "../ui";
import { BackBar } from "./Settings";

const sharesLabel = (v: number) => v.toLocaleString("ko-KR", { maximumFractionDigits: 4 });
const priceLabel = (v: number, cur: Holding["currency"]) =>
  cur === "USD" ? `$${v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : `${won(v)}원`;
const signed = (v: number) => `${v >= 0 ? "+" : "-"}${won(Math.abs(v))}원`;
const tone = (v: number) => (v > 0 ? "inc" : v < 0 ? "danger" : "");

/** 주식·ETF를 종목별로 적고, 매매차익에 받은 배당까지 더해 실제로 얼마 벌었는지 본다 */
export function Stocks() {
  const { data: acc } = useAccounts();
  const { data: holdings } = useHoldings();
  const { data: cats } = useCategories();
  const { data: goal } = useDividendGoal();
  const { data: s } = useSettings();
  const { ids: divIds } = dividendCats(cats, goal);
  const { data: divTx } = useDividendTx(divIds);
  const [editing, setEditing] = useState<{ h?: Holding } | null>(null);

  if (!acc || !holdings) {
    return <main className="page"><BackBar title="주식 기록" href="/assets" /><Skeleton h={180} /><Skeleton h={240} /></main>;
  }

  const usd = Number(s?.usd_krw ?? USD_KRW_DEFAULT);
  const stockGroups = acc.groups.filter((g) => g.is_stock);
  const mine = holdings.filter((h) => !h.hidden);
  const rows = divTx ?? [];

  const items = mine.map((h) => {
    const matched = rows.filter((r) => matchesHolding(h, r));
    return { h, matched, stat: holdingStat(h, matched.reduce((t, r) => t + r.amount, 0), usd) };
  });

  const cost = items.reduce((t, x) => t + x.stat.cost, 0);
  const value = items.reduce((t, x) => t + x.stat.value, 0);
  const priceGain = value - cost;
  const dividend = items.reduce((t, x) => t + x.stat.dividend, 0);
  const totalGain = priceGain + dividend;
  const hasUsd = mine.some((h) => h.currency === "USD");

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
            아직 적어 둔 종목이 없어요.<br />몇 주 있고 평균 얼마에 샀는지 적으면 수익률을 내 드려요.
          </p>
        </section>
      ) : (
        <div className="cols lean">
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
              <div className="plan-row num hi" style={{ borderTop: "1px solid var(--line)", marginTop: 4, paddingTop: 10 }}>
                <span className="k">실제 이득</span>
                <span className={`v ${tone(totalGain)}`} style={{ fontSize: 17, fontWeight: 700 }}>{signed(totalGain)}</span>
              </div>
            </section>

            {hasUsd && <UsdRate usd={usd} saved={s?.usd_krw != null} />}
          </div>

          <div className="col">
            <div className="sec-head"><h2>종목</h2><span className="cap">누르면 고칠 수 있어요</span></div>
            {items.map(({ h, matched, stat }) => {
              const g = acc.groups.find((x) => x.id === h.group_id);
              return (
                <section key={h.id} className="card" style={{ padding: "16px 20px" }}>
                  <button type="button" className="ag-head" style={{ width: "100%", textAlign: "left" }} onClick={() => setEditing({ h })}>
                    <IconTile name={g?.icon ?? "trending-up"} color={g?.color ?? "#3f6b8a"} small />
                    <span style={{ minWidth: 0, flex: 1 }}>
                      <span className="t" style={{ display: "block" }}>{h.name}{h.ticker ? ` · ${h.ticker}` : ""}</span>
                      <span className="s" style={{ display: "block" }}>
                        {sharesLabel(h.shares)}주 · 평단 {priceLabel(h.avg_price, h.currency)}
                        {stat.priced ? ` · 지금 ${priceLabel(Number(h.current_price), h.currency)}` : ""}
                      </span>
                    </span>
                    {h.is_dividend && <span className="pill mute">배당주</span>}
                  </button>

                  {!stat.priced && (
                    <p className="cap-s" style={{ marginTop: 10, lineHeight: 1.55 }}>
                      지금 가격을 적으면 수익률을 내 드려요. 아직은 산 값으로 둘게요.
                    </p>
                  )}

                  <div style={{ marginTop: 10 }}>
                    <div className="plan-row num"><span className="k">투자한 돈</span><span className="v">{won(stat.cost)}원</span></div>
                    {stat.priced && (
                      <>
                        <div className="plan-row num"><span className="k">평가금액</span><span className="v">{won(stat.value)}원</span></div>
                        <div className="plan-row num"><span className="k">매매차익</span>
                          <span className={`v ${tone(stat.priceGain)}`}>{signed(stat.priceGain)} ({pctLabel(stat.pricePct)})</span>
                        </div>
                      </>
                    )}
                    {(h.is_dividend || stat.dividend > 0) && (
                      <div className="plan-row num"><span className="k">받은 배당</span>
                        <span className="v gold">+{won(stat.dividend)}원 ({pctLabel(stat.dividendPct)})</span>
                      </div>
                    )}
                    {(stat.priced || stat.dividend > 0) && (
                      <div className="plan-row num hi" style={{ borderTop: "1px solid var(--line)", marginTop: 4, paddingTop: 10 }}>
                        <span className="k">실제 이득</span>
                        <span className={`v ${tone(stat.totalGain)}`} style={{ fontSize: 17, fontWeight: 700 }}>
                          {signed(stat.totalGain)} ({pctLabel(stat.totalPct)})
                        </span>
                      </div>
                    )}
                  </div>

                  {(h.is_dividend || stat.dividend > 0) && (
                    <p className="cap-s" style={{ marginTop: 10, lineHeight: 1.55 }}>
                      배당 기록 {matched.length}건을 이 종목으로 봤어요
                      {h.dividend_manual > 0 ? ` · 직접 적은 ${won(h.dividend_manual)}원 포함` : ""}
                      {h.ticker ? ` · 메모나 문자에서 티커를 찾아 모아요 (${h.ticker})` : " · 티커를 적으면 저절로 모여요"}
                    </p>
                  )}
                  {h.memo && <p className="cap-s" style={{ marginTop: 8 }}>{h.memo}</p>}
                </section>
              );
            })}
          </div>
        </div>
      )}

      <div className="narrow-center">
        <button type="button" className="btn l primary" onClick={() => setEditing({})}><Icon name="plus" />종목 추가</button>
        <p className="cap-s center" style={{ marginTop: 10, lineHeight: 1.6 }}>
          배당은 배당금으로 기록한 수입에서 종목별로 모아요.<br />
          종목 평가금액은 순자산에 들어가요. 증권사 계좌도 따로 만들었다면 아직 안 산 예수금만 남겨 두세요.
        </p>
      </div>

      <Sheet open={!!editing} onClose={() => setEditing(null)} label="종목">
        {editing && (
          <HoldingForm key={editing.h?.id ?? "new"} h={editing.h} groups={acc.groups} count={holdings.length} usd={usd}
            onDone={() => setEditing(null)} />
        )}
      </Sheet>
    </main>
  );
}

function HoldingForm({ h, groups, count, usd, onDone }: { h?: Holding; groups: AssetGroup[]; count: number; usd: number; onDone: () => void }) {
  const pickable = groups.filter((g) => g.kind !== "debt" && (g.is_stock || g.id === h?.group_id));
  const [gid, setGid] = useState(h?.group_id ?? pickable[0]?.id ?? null);
  const [name, setName] = useState(h?.name ?? "");
  const [ticker, setTicker] = useState(h?.ticker ?? "");
  const [currency, setCurrency] = useState<Holding["currency"]>(h?.currency ?? "KRW");
  const [shares, setShares] = useState(h ? sharesLabel(h.shares) : "");
  const [avg, setAvg] = useState(h?.avg_price ? String(h.avg_price) : "");
  const [cur, setCur] = useState(h?.current_price != null ? String(h.current_price) : "");
  const [isDiv, setIsDiv] = useState(h?.is_dividend ?? false);
  const [divManual, setDivManual] = useState(h?.dividend_manual ?? 0);
  const [memo, setMemo] = useState(h?.memo ?? "");
  const [removing, setRemoving] = useState(false);
  const { run, busy } = useBusy();
  const toast = useToast();

  const num = (v: string) => Number(v.replace(/[^\d.]/g, "")) || 0;
  const dec = (v: string) => v.replace(/[^\d.]/g, "").slice(0, 14);

  async function save() {
    if (!name.trim()) { toast("종목 이름을 적어 주세요"); return; }
    if (num(shares) <= 0) { toast("몇 주인지 적어 주세요"); return; }
    const price = num(cur);
    const ok = await run(() => saveHolding({
      id: h?.id, group_id: gid, name: name.trim(), ticker: ticker.trim().toUpperCase() || null, currency,
      shares: num(shares), avg_price: num(avg), current_price: price || null,
      price_on: price ? (price === Number(h?.current_price) ? h?.price_on ?? dateKey(new Date()) : dateKey(new Date())) : null,
      is_dividend: isDiv, dividend_manual: isDiv ? divManual : 0, memo: memo.trim() || null,
      ...(h ? {} : { sort: count + 1 }),
    }));
    if (ok) { toast(h ? "저장했어요" : `${josa(name.trim(), "을", "를")} 추가했어요`); onDone(); }
  }

  async function remove() {
    if (!removing) { setRemoving(true); return; }
    const ok = await run(() => deleteHolding(h!.id), "지우지 못했어요");
    if (ok) { toast("지웠어요"); onDone(); }
  }

  const unit = CURRENCY_LABEL[currency];

  return (
    <div>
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

      <div className="kv-2">
        <div>
          <label className="lbl" htmlFor="h-shares">몇 주</label>
          <input id="h-shares" className="input num" inputMode="decimal" value={shares} placeholder="10"
            onChange={(e) => setShares(dec(e.target.value))} />
        </div>
        <div>
          <label className="lbl" htmlFor="h-avg">평균 매수가 ({unit})</label>
          <input id="h-avg" className="input num" inputMode="decimal" value={avg} placeholder="68000"
            onChange={(e) => setAvg(dec(e.target.value))} />
        </div>
      </div>

      <label className="lbl" htmlFor="h-cur">지금 가격 ({unit}) <span style={{ color: "var(--ink3)" }}>(나중에 적어도 돼요)</span></label>
      <input id="h-cur" className="input num" inputMode="decimal" value={cur} placeholder="74500"
        onChange={(e) => setCur(dec(e.target.value))} />
      <p className="cap-s num" style={{ marginTop: 8, lineHeight: 1.55 }}>
        투자한 돈 {won(num(shares) * num(avg) * (currency === "USD" ? usd : 1))}원
        {num(cur) > 0 && ` · 평가금액 ${won(num(shares) * num(cur) * (currency === "USD" ? usd : 1))}원`}
        {currency === "USD" && " (환율로 바꾼 값이에요)"}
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
          {removing && <p className="cap-s" style={{ marginTop: 8, color: "var(--danger)" }}>종목 기록만 지워요. 기록해 둔 이체와 배당은 그대로 남아요.</p>}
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
