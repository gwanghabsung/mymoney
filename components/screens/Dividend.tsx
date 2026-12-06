"use client";

import Link from "next/link";
import { useState } from "react";
import {
  byId, saveDividendGoal, useSettings, useAccounts, useCategories, useDividendGoal, useDividendTx, useHoldings,
  useMonthTx, useTrades,
} from "@/lib/data";
import { buildDividendHistory, divWon, dividendCats, type DivPeriod } from "@/lib/dividend";
import { USD_KRW_DEFAULT, freqLabel, holdingStat, matchesHolding, plannedYear, plannedYieldPct } from "@/lib/stock";
import { addMonths, hhmm, josa, monthKey, onlyDigits, parseMonth, short, usd, won } from "@/lib/format";
import type { AssetGroup, Category, DividendGoal, Holding } from "@/lib/types";
import { Icon, IconTile } from "../Icon";
import { useOpenTx } from "../TxSheet";
import { Bar, Seg, Sheet, Skeleton, useBusy, useToast } from "../ui";

const RING = 2 * Math.PI * 17;
const dayText = (iso: string) => {
  const d = new Date(iso);
  return `${d.getMonth() + 1}월 ${d.getDate()}일`;
};
const DEFAULTS = { target_monthly: 200000, yield_pct: 4, months: 48 };

export function Dividend() {
  const now = new Date();
  const thisMonth = monthKey(now);
  const [editing, setEditing] = useState(false);
  const [span, setSpan] = useState<"month" | "year">("month");
  const openTx = useOpenTx();
  const { data: goal } = useDividendGoal();
  const { data: cats } = useCategories();
  const { data: acc } = useAccounts();
  const { data: holdings } = useHoldings();
  const { data: settings } = useSettings();
  const { top: divCat, ids: divIds } = dividendCats(cats, goal);
  const { data: divTx } = useDividendTx(divIds);
  const { data: monthTx } = useMonthTx(thisMonth);
  const { data: trades } = useTrades();

  // 최근 12개월(이번 달 포함)
  const months12 = Array.from({ length: 12 }, (_, i) => addMonths(thisMonth, i - 11));

  if (!cats || !acc) return <main className="page"><div className="topbar"><h1>배당</h1></div><Skeleton h={200} /><Skeleton h={260} /></main>;

  const usdRate = Number(settings?.usd_krw ?? USD_KRW_DEFAULT);
  const byHoldings = (goal?.principal_mode ?? "holdings") === "holdings";
  const groupIds = goal?.principal_group_ids ?? [];
  const principalAccounts = acc.accounts.filter((a) => !a.hidden && groupIds.includes(a.group_id));

  const rows = divTx ?? [];

  // 기록을 한 번만 훑으면서 달별 합계와 "이 기록은 어느 종목 것인지"를 같이 만든다
  const live = (holdings ?? []).filter((h) => !h.hidden);
  const matchedBy = new Map<string, typeof rows>();
  const ownerOf = new Map<string, Holding>();
  const perMonth = new Map<string, number>();
  const thisYearNum = now.getFullYear();
  let allTime = 0;
  let thisYear = 0;
  let thisMonthGot = 0;
  for (const r of rows) {
    const d = new Date(r.occurred_at);
    const m = monthKey(d);
    // 달러로 들어온 배당은 지금 환율로 센다. 원금도 지금 환율이라 그래야 배당률이 맞는다
    const w = divWon(r, usdRate);
    allTime += w;
    if (d.getFullYear() === thisYearNum) thisYear += w;
    if (m === thisMonth) thisMonthGot += w;
    perMonth.set(m, (perMonth.get(m) ?? 0) + w);
    const h = live.find((x) => matchesHolding(x, r));
    if (!h) continue;
    ownerOf.set(r.id, h);
    const got = matchedBy.get(h.id);
    if (got) got.push(r); else matchedBy.set(h.id, [r]);
  }

  const last12Set = new Set(months12);
  const perHolding = live.map((h) => {
    const matched = matchedBy.get(h.id) ?? [];
    return {
      h,
      matched,
      got: matched.reduce((t, r) => t + divWon(r, usdRate), 0),
      last12: matched.reduce((t, r) => t + (last12Set.has(monthKey(new Date(r.occurred_at))) ? divWon(r, usdRate) : 0), 0),
      value: holdingStat(h, 0, usdRate).value,
      plan: plannedYear(h, usdRate),
    };
  }).filter((x) => x.h.is_dividend || x.matched.length > 0);
  const matchedIds = new Set(ownerOf.keys());

  // 원금 = 배당주 종목의 평가금액, 또는 고른 자산 그룹의 잔액 + 그 그룹의 종목
  const principalStocks = (holdings ?? []).filter((h) => !h.hidden && h.group_id && groupIds.includes(h.group_id));
  const principal = byHoldings
    ? perHolding.reduce((s, x) => s + x.value, 0)
    : principalAccounts.reduce((s, a) => s + a.balance, 0)
      + principalStocks.reduce((s, h) => s + holdingStat(h, 0, usdRate).value, 0);
  const monthly = months12.map((m) => ({ m, v: perMonth.get(m) ?? 0 }));
  const last12 = monthly.reduce((s, x) => s + x.v, 0);

  // 종목에 적어 둔 배당 주기·1주당 금액으로 낸 1년치
  const plannedYearTotal = perHolding.reduce((s, x) => s + x.plan, 0);
  const plannedPct = principal > 0 ? (plannedYearTotal / principal) * 100 : 0;
  const hasPlan = plannedYearTotal > 0;

  const trailingPct = principal > 0 ? (last12 / principal) * 100 : 0;
  const mode = goal?.yield_mode ?? "manual";
  const yieldPct = mode === "trailing" ? trailingPct : mode === "planned" ? plannedPct : (goal?.yield_pct ?? DEFAULTS.yield_pct);
  const targetMonthly = goal?.target_monthly ?? DEFAULTS.target_monthly;
  // 종목으로 낼 때는 평균 배당률이 아니라 종목마다 더한 값을 그대로 쓴다
  const expected = mode === "planned" ? plannedYearTotal / 12 : (principal * yieldPct) / 100 / 12;
  const progress = targetMonthly > 0 ? Math.min(100, (expected / targetMonthly) * 100) : 0;
  const needPrincipal = yieldPct > 0 ? (targetMonthly * 12) / (yieldPct / 100) : 0;

  const target = goal?.target_date ? new Date(goal.target_date) : null;
  const monthsLeft = target
    ? Math.max(1, (target.getFullYear() - now.getFullYear()) * 12 + (target.getMonth() - now.getMonth()))
    : DEFAULTS.months;
  const buyPlan = needPrincipal > principal ? (needPrincipal - principal) / monthsLeft : 0;

  // 이번 달 산 금액: 종목으로 보면 매수 기록, 그룹으로 보면 그 계좌로 넣은 이체
  const principalIds = new Set(principalAccounts.map((a) => a.id));
  const rateOf = (id: string) => (byId(holdings).get(id)?.currency === "USD" ? usdRate : 1);
  const bought = byHoldings
    ? (trades ?? [])
      .filter((t) => t.kind === "buy" && monthKey(new Date(`${t.traded_on}T00:00:00`)) === thisMonth)
      .reduce((s, t) => s + (t.shares * t.price + t.fee) * rateOf(t.holding_id), 0)
    : (monthTx ?? [])
      .filter((t) => t.kind === "transfer" && t.to_account_id && principalIds.has(t.to_account_id))
      .reduce((s, t) => s + t.amount, 0);
  const boughtPct = buyPlan > 0 ? Math.min(100, (bought / buyPlan) * 100) : bought > 0 ? 100 : 0;

  const firstGot = rows.length ? new Date(rows[rows.length - 1].occurred_at) : null;
  const maxMonthly = Math.max(1, ...monthly.map((x) => x.v));
  // 받은 배당을 달·해로 묶고, 그때 넣어 둔 돈에 견준다 (매매 기록으로 달마다 되짚는다)
  const history = buildDividendHistory(rows, perHolding.map((x) => x.h), trades ?? [], usdRate, now, principal);
  const periods = span === "month" ? history.months : history.years;
  const accName = (id: string | null) => (id ? acc.accounts.find((a) => a.id === id)?.name ?? "" : "");
  const needsSetup = !divCat || (byHoldings ? perHolding.length === 0 : groupIds.length === 0);
  const unmatched = rows.filter((r) => !matchedIds.has(r.id)).reduce((t, r) => t + divWon(r, usdRate), 0);
  const holdingOf = (id: string) => ownerOf.get(id) ?? null;

  return (
    <main className="page wide">
      <div className="topbar">
        <h1>배당</h1>
        <button type="button" className="icon-btn" aria-label="목표 바꾸기" onClick={() => setEditing(true)}><Icon name="pencil" /></button>
      </div>

      {needsSetup && (
        <button type="button" className="notice" onClick={() => setEditing(true)}>
          <IconTile name="coins" color="#9a6a12" small />
          <span style={{ flex: 1, textAlign: "left" }}>
            <span style={{ display: "block", fontSize: 15, fontWeight: 600 }}>
              {!divCat ? "배당 카테고리를 먼저 골라 주세요" : byHoldings ? "배당주 종목을 먼저 적어 주세요" : "어떤 자산을 원금으로 볼지 골라 주세요"}
            </span>
            <span style={{ display: "block", fontSize: 13, color: "var(--ink2)", marginTop: 2 }}>목표와 함께 한 번만 정하면 돼요</span>
          </span>
          <Icon name="chevron-right" className="chev" />
        </button>
      )}

      <div className="cols lean">
        <div className="col">
          <section className="card">
            <p className="cap num">목표 월 배당 {won(targetMonthly)}원</p>
            <div className="goal-ring">
              <div className="dial">
                <svg viewBox="0 0 42 42" role="img" aria-label={`목표의 ${Math.round(progress)}%`}>
                  <circle cx="21" cy="21" r="17" fill="none" style={{ stroke: "var(--fill-2)" }} strokeWidth="5" />
                  <circle cx="21" cy="21" r="17" fill="none" style={{ stroke: "var(--gold)" }} strokeWidth="5" strokeLinecap="round"
                    strokeDasharray={`${((progress / 100) * RING).toFixed(2)} ${RING.toFixed(2)}`} />
                </svg>
                <b className="num">{Math.round(progress)}%</b>
              </div>
              <div>
                <p className="cap-s">지금 보유로 받을 예상 월 배당</p>
                <p className="mid num">{won(expected)}원</p>
                <p className="cap-s num" style={{ marginTop: 6 }}>
                  {expected >= targetMonthly
                    ? "목표를 채웠어요"
                    : <>목표까지 월 <b style={{ color: "var(--ink)" }}>{won(targetMonthly - expected)}원</b> 더</>}
                </p>
              </div>
            </div>
          </section>

          <div className="tiles num">
            <div className="tile">
              <span>지금까지 받은 배당</span>
              <b className="gold">{won(allTime)}원</b>
              <small>{firstGot ? `${firstGot.getFullYear()}년 ${firstGot.getMonth() + 1}월부터` : "아직 없어요"}</small>
            </div>
            <div className="tile">
              <span>올해 받은 배당</span>
              <b>{won(thisYear)}원</b>
              <small>이번 달 {won(thisMonthGot)}원</small>
            </div>
          </div>

          <section className="card">
            <p className="cap">목표까지 매달 살 금액</p>
            <p className="big num">{won(buyPlan)}원</p>
            <div style={{ marginTop: 12 }}><Bar pct={boughtPct} lv="gold" /></div>
            <p className="cap-s num" style={{ marginTop: 8 }}>
              이번 달 {won(bought)}원 샀어요
              {buyPlan > bought && <> · <b style={{ color: "var(--ink)" }}>{won(buyPlan - bought)}원</b> 남았어요</>}
              {buyPlan > 0 && bought >= buyPlan && <> · 이번 달 몫을 다 샀어요</>}
            </p>
            <div className="hr" style={{ margin: "16px 0 6px" }} />
            <div className="plan-row num"><span className="k">목표 날짜</span><span className="v">{target ? `${target.getFullYear()}년 ${target.getMonth() + 1}월 (${monthsLeft}개월)` : "아직 없어요"}</span></div>
            <div className="plan-row num"><span className="k">필요한 원금</span><span className="v">{won(needPrincipal)}원</span></div>
            <div className="plan-row num"><span className="k">지금 원금</span><span className="v">{won(principal)}원</span></div>
            <div className="plan-row num">
              <span className="k">배당률</span>
              <span className="v">연 {yieldPct.toFixed(1)}%
                <span className="pill mute" style={{ marginLeft: 4 }}>{mode === "trailing" ? "최근 12개월" : mode === "planned" ? "종목에서 계산" : "직접 적음"}</span>
              </span>
            </div>
            {(mode !== "trailing" && trailingPct > 0) || (mode !== "planned" && hasPlan) ? (
              <p className="cap-s num" style={{ marginTop: 2, lineHeight: 1.6 }}>
                {mode !== "planned" && hasPlan && <>종목에 적어 둔 배당으로 재면 연 {plannedPct.toFixed(1)}%<br /></>}
                {mode !== "trailing" && trailingPct > 0 && <>받은 배당으로 재면 연 {trailingPct.toFixed(1)}%</>}
              </p>
            ) : null}
            {byHoldings ? (
              <Link href="/assets/stocks" className="btn primary l" style={{ marginTop: 12 }}>이번 달 매수 적기</Link>
            ) : (
              <button type="button" className="btn primary l" style={{ marginTop: 12 }} onClick={() => openTx({ kind: "transfer" })}>
                이번 달 매수 기록하기
              </button>
            )}
          </section>
        </div>

        <div className="col">
          <section className="card">
            <p className="cap">받은 배당</p>
            {allTime > 0 ? (
              <>
                <div style={{ marginTop: 12 }}>
                  <Seg value={span} onChange={setSpan} options={[["month", "월별"], ["year", "연별"]]} />
                </div>
                {span === "month" && last12 > 0 && (
                  <>
                    <div className="mbars">
                      {monthly.map((x, i) => (
                        <i key={x.m} className={i === 11 ? "cur" : ""} style={{ height: `${Math.max(2, (x.v / maxMonthly) * 100)}%` }}
                          title={`${parseMonth(x.m).m}월 ${won(x.v)}원`} />
                      ))}
                    </div>
                    <div className="mlab">{monthly.map((x) => <span key={x.m}>{parseMonth(x.m).m}</span>)}</div>
                    <p className="cap-s num" style={{ marginTop: 10 }}>최근 12개월 {won(last12)}원 · 한 달 평균 {won(last12 / 12)}원</p>
                  </>
                )}
                <div className="rows-divided" style={{ marginTop: span === "month" && last12 > 0 ? 6 : 14 }}>
                  {periods.map((p) => <PeriodRow key={p.key} p={p} span={span} />)}
                </div>
                <p className="cap-s num" style={{ marginTop: 10, lineHeight: 1.6 }}>
                  배당률은 그때까지 그 종목들에 넣어 둔 돈에 견준 값이에요.
                  {!history.tracked && <><br />매매 기록이 없어서 지금 원금 {short(principal)}원으로 쟀어요.</>}
                </p>
              </>
            ) : (
              <p className="empty">아직 받은 배당이 없어요{divCat ? ` · ${josa(divCat.name, "으로", "로")} 기록하면 여기에 모여요` : ""}</p>
            )}
          </section>

          {perHolding.length > 0 && (
            <>
              <div className="sec-head"><h2>종목별 배당</h2><Link href="/assets/stocks" className="cap">종목 고치기</Link></div>
              <section className="card tight">
                {perHolding.slice().sort((a, b) => b.plan - a.plan || b.got - a.got).map(({ h, got, last12: got12, value, plan }) => (
                  <div key={h.id} className="row">
                    <IconTile name="trending-up" color="#3f6b8a" />
                    <span className="main">
                      <span className="t">{h.name}{h.ticker ? ` · ${h.ticker}` : ""}</span>
                      <span className="s num">
                        {plan > 0
                          ? `${freqLabel(h.pay_freq)} · 예상 월 ${won(plan / 12)}원 · 연 ${plannedYieldPct(h).toFixed(1)}%`
                          : `${value > 0 ? `${won(value)}원 보유` : "보유 없음"}${got12 > 0 && value > 0 ? ` · 배당률 연 ${((got12 / value) * 100).toFixed(1)}%` : ""}`}
                      </span>
                    </span>
                    <span className={`amt num ${got > 0 ? "gold" : ""}`}>{got > 0 ? `+${won(got)}원` : "아직"}</span>
                  </div>
                ))}
                {unmatched > 0 && (
                  <div className="row">
                    <IconTile name="coins" color="#8b8f98" />
                    <span className="main">
                      <span className="t">어느 종목인지 모르는 배당</span>
                      <span className="s">종목에 티커를 적어 두면 저절로 붙어요</span>
                    </span>
                    <span className="amt num">+{won(unmatched)}원</span>
                  </div>
                )}
              </section>
            </>
          )}

          <div className="sec-head"><h2>최근 배당</h2></div>
          <section className="card tight">
            {rows.length ? rows.slice(0, 8).map((r) => (
              <div key={r.id} className="row">
                <IconTile name={divCat?.icon ?? "coins"} color={divCat?.color ?? "#9a6a12"} />
                <span className="main">
                  <span className="t">{r.memo || divCat?.name || "배당금"}</span>
                  <span className="s">
                    {dayText(r.occurred_at)} · {holdingOf(r.id)?.name || accName(r.account_id) || hhmm(new Date(r.occurred_at))}
                  </span>
                </span>
                <span className="amt num inc">
                  {r.amount_usd == null
                    ? <>+{won(r.amount)}원</>
                    : <>+{usd(Number(r.amount_usd))}달러<small>{won(divWon(r, usdRate))}원</small></>}
                </span>
              </div>
            )) : <p className="empty">배당금을 수입으로 기록하면 여기에 쌓여요</p>}
          </section>
        </div>
      </div>

      <Sheet open={editing} onClose={() => setEditing(false)} label="배당 목표">
        {editing && <GoalForm goal={goal ?? null} cats={cats} groups={acc.groups} holdings={holdings ?? []}
          trailingPct={trailingPct} plannedPct={plannedPct} onDone={() => setEditing(false)} />}
      </Sheet>
    </main>
  );
}

/** 한 달 또는 한 해에 받은 배당과, 그때 원금에 견준 배당률 */
function PeriodRow({ p, span }: { p: DivPeriod; span: "month" | "year" }) {
  const title = span === "month"
    ? `${p.key.slice(0, 4)}년 ${Number(p.key.slice(5))}월`
    : `${p.key}년`;
  const sub = p.principal > 0
    ? `원금 ${span === "year" ? "평균 " : ""}${short(p.principal)}원${p.soFar ? ` · ${p.soFar}달치` : ""}`
    : "그때 넣어 둔 돈을 몰라요";
  return (
    <div className="row">
      <span className="main">
        <span className="t num">{title}</span>
        <span className="s num">{sub}</span>
      </span>
      <span className="amt num gold">
        +{won(p.amount)}원
        <small>{p.pct == null ? "배당률 —" : `${span === "month" ? "월" : "연"} ${p.pct.toFixed(2)}%`}</small>
      </span>
    </div>
  );
}

function GoalForm({ goal, cats, groups, holdings, trailingPct, plannedPct, onDone }: {
  goal: DividendGoal | null; cats: Category[]; groups: AssetGroup[]; holdings: Holding[];
  trailingPct: number; plannedPct: number; onDone: () => void;
}) {
  const [monthly, setMonthly] = useState(goal?.target_monthly ?? DEFAULTS.target_monthly);
  const [date, setDate] = useState(goal?.target_date ? goal.target_date.slice(0, 7) : addMonths(monthKey(new Date()), DEFAULTS.months));
  const [mode, setMode] = useState<DividendGoal["yield_mode"]>(goal?.yield_mode ?? "manual");
  const [pct, setPct] = useState(String(goal?.yield_pct ?? DEFAULTS.yield_pct));
  const [picked, setPicked] = useState<string[]>(goal?.principal_group_ids ?? []);
  const [pmode, setPmode] = useState<"holdings" | "groups">(goal?.principal_mode ?? "holdings");
  const [catId, setCatId] = useState<string | null>(
    goal?.category_id ?? cats.find((c) => c.kind === "income" && !c.parent_id && c.name === "배당금")?.id ?? null,
  );
  const { run, busy } = useBusy();
  const toast = useToast();
  const incomeTops = cats.filter((c) => c.kind === "income" && !c.parent_id && (!c.hidden || c.id === catId));
  const assetGroups = groups.filter((g) => g.kind !== "debt");
  const divHoldings = holdings.filter((h) => !h.hidden && h.is_dividend);

  async function save() {
    const value = Number(pct);
    if (mode === "manual" && (!Number.isFinite(value) || value <= 0)) { toast("배당률을 적어 주세요"); return; }
    const ok = await run(() =>
      saveDividendGoal({
        target_monthly: monthly,
        target_date: `${date}-01`,
        yield_mode: mode,
        yield_pct: mode === "manual" ? value : Number((mode === "planned" ? plannedPct : trailingPct).toFixed(2)),
        principal_mode: pmode,
        principal_group_ids: picked,
        category_id: catId,
      }),
    );
    if (ok) { toast("목표를 저장했어요"); onDone(); }
  }

  return (
    <div>
      <p className="mid">배당 목표</p>
      <label className="lbl" htmlFor="goal-monthly">목표 월 배당</label>
      <input id="goal-monthly" className="input num" inputMode="numeric" value={monthly ? won(monthly) : ""} placeholder="200,000"
        onChange={(e) => setMonthly(Math.min(onlyDigits(e.target.value), 999_999_999))} />
      <label className="lbl" htmlFor="goal-date">언제까지</label>
      <input id="goal-date" className="input" type="month" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />

      <p className="lbl">배당률</p>
      <Seg value={mode} onChange={setMode}
        options={[["planned", "종목에서"], ["trailing", "받은 배당"], ["manual", "직접 적기"]]} />
      {mode === "manual" ? (
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 8 }}>
          <input className="input num" inputMode="decimal" style={{ flex: 1 }} value={pct} aria-label="연 배당률"
            onChange={(e) => setPct(e.target.value.replace(/[^\d.]/g, "").slice(0, 5))} />
          <span style={{ fontWeight: 600 }}>%</span>
        </div>
      ) : mode === "trailing" ? (
        <p className="cap-s num" style={{ marginTop: 8, lineHeight: 1.55 }}>
          최근 12개월 받은 배당으로 계산하면 연 {trailingPct.toFixed(1)}%예요. 기록이 쌓이면 저절로 바뀌어요.
        </p>
      ) : (
        <p className="cap-s num" style={{ marginTop: 8, lineHeight: 1.55 }}>
          {plannedPct > 0
            ? <>종목에 적어 둔 배당 주기와 1주당 금액으로 계산하면 연 {plannedPct.toFixed(1)}%예요. 종목을 고치면 저절로 바뀌어요.</>
            : <>주식 기록에서 배당주에 <b>얼마나 자주</b> 주는지와 <b>1주당 얼마</b>인지를 적으면 여기서 계산해 드려요.</>}
        </p>
      )}

      <p className="lbl">배당 원금을 어디서 볼까요?</p>
      <Seg value={pmode} onChange={setPmode} options={[["holdings", "배당주 종목"], ["groups", "자산 그룹"]]} />
      {pmode === "holdings" ? (
        <>
          <p className="cap-s" style={{ marginTop: 8, lineHeight: 1.55 }}>
            주식 기록에서 <b>배당주</b>로 표시한 종목의 평가금액이 &apos;지금 원금&apos;이 돼요.
            받은 배당도 종목마다 나눠 보여 드려요.
          </p>
          <p className="cap-s" style={{ marginTop: 6, color: "var(--ink)" }}>
            {divHoldings.length
              ? `지금 배당주: ${divHoldings.map((h) => h.name).join(" · ")}`
              : "아직 배당주로 표시한 종목이 없어요"}
          </p>
        </>
      ) : (
        <>
          <div className="chips wrap" style={{ marginTop: 10 }}>
            {assetGroups.map((g) => {
              const on = picked.includes(g.id);
              return (
                <button key={g.id} type="button" className={`chip soft${on ? " on" : ""}`} aria-pressed={on}
                  onClick={() => setPicked(on ? picked.filter((x) => x !== g.id) : [...picked, g.id])}>
                  {g.name}
                </button>
              );
            })}
          </div>
          <p className="cap-s" style={{ marginTop: 8 }}>고른 그룹의 잔액이 &apos;지금 원금&apos;이 돼요.</p>
        </>
      )}

      <p className="lbl">어떤 수입이 배당인가요?</p>
      <div className="chips wrap">
        {incomeTops.map((c) => (
          <button key={c.id} type="button" className={`chip soft${catId === c.id ? " on" : ""}`} aria-pressed={catId === c.id} onClick={() => setCatId(c.id)}>
            {c.name}
          </button>
        ))}
      </div>

      <button type="button" className="btn primary" style={{ marginTop: 18 }} onClick={save} disabled={busy}>목표 저장하기</button>
    </div>
  );
}
