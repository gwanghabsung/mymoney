"use client";

import { useState } from "react";
import { saveDividendGoal, useSettings, useAccounts, useCategories, useDividendGoal, useDividendTx, useHoldings, useMonthTx } from "@/lib/data";
import { dividendCats } from "@/lib/dividend";
import { USD_KRW_DEFAULT, holdingStat } from "@/lib/stock";
import { addMonths, hhmm, josa, monthKey, onlyDigits, parseMonth, won } from "@/lib/format";
import type { Category, DividendGoal } from "@/lib/types";
import { Icon, IconTile } from "../Icon";
import { useOpenTx } from "../TxSheet";
import { Bar, Seg, Sheet, Skeleton, useBusy, useToast } from "../ui";

const RING = 2 * Math.PI * 17;
const DEFAULTS = { target_monthly: 200000, yield_pct: 4, months: 48 };

export function Dividend() {
  const now = new Date();
  const thisMonth = monthKey(now);
  const [editing, setEditing] = useState(false);
  const openTx = useOpenTx();
  const { data: goal } = useDividendGoal();
  const { data: cats } = useCategories();
  const { data: acc } = useAccounts();
  const { data: holdings } = useHoldings();
  const { data: settings } = useSettings();
  const { top: divCat, ids: divIds } = dividendCats(cats, goal);
  const { data: divTx } = useDividendTx(divIds);
  const { data: monthTx } = useMonthTx(thisMonth);

  if (!cats || !acc) return <main className="page"><div className="topbar"><h1>배당</h1></div><Skeleton h={200} /><Skeleton h={260} /></main>;

  const groupIds = goal?.principal_group_ids ?? [];
  const principalAccounts = acc.accounts.filter((a) => !a.hidden && groupIds.includes(a.group_id));
  // 원금 = 고른 그룹의 계좌 잔액 + 그 그룹에 적어 둔 종목 평가금액
  const usdRate = Number(settings?.usd_krw ?? USD_KRW_DEFAULT);
  const principalStocks = (holdings ?? []).filter((h) => !h.hidden && h.group_id && groupIds.includes(h.group_id));
  const principal = principalAccounts.reduce((s, a) => s + a.balance, 0)
    + principalStocks.reduce((s, h) => s + holdingStat(h, 0, usdRate).value, 0);

  const inMonth = (iso: string, m: string) => monthKey(new Date(iso)) === m;
  const rows = divTx ?? [];
  const sum = (f: (iso: string) => boolean) => rows.filter((r) => f(r.occurred_at)).reduce((s, r) => s + r.amount, 0);
  const allTime = rows.reduce((s, r) => s + r.amount, 0);
  const thisYear = sum((iso) => new Date(iso).getFullYear() === now.getFullYear());
  const thisMonthGot = sum((iso) => inMonth(iso, thisMonth));

  // 최근 12개월(이번 달 포함)
  const months = Array.from({ length: 12 }, (_, i) => addMonths(thisMonth, i - 11));
  const monthly = months.map((m) => ({ m, v: sum((iso) => inMonth(iso, m)) }));
  const last12 = monthly.reduce((s, x) => s + x.v, 0);

  const trailingPct = principal > 0 ? (last12 / principal) * 100 : 0;
  const yieldPct = goal?.yield_mode === "trailing" ? trailingPct : (goal?.yield_pct ?? DEFAULTS.yield_pct);
  const targetMonthly = goal?.target_monthly ?? DEFAULTS.target_monthly;
  const expected = (principal * yieldPct) / 100 / 12;
  const progress = targetMonthly > 0 ? Math.min(100, (expected / targetMonthly) * 100) : 0;
  const needPrincipal = yieldPct > 0 ? (targetMonthly * 12) / (yieldPct / 100) : 0;

  const target = goal?.target_date ? new Date(goal.target_date) : null;
  const monthsLeft = target
    ? Math.max(1, (target.getFullYear() - now.getFullYear()) * 12 + (target.getMonth() - now.getMonth()))
    : DEFAULTS.months;
  const buyPlan = needPrincipal > principal ? (needPrincipal - principal) / monthsLeft : 0;

  const principalIds = new Set(principalAccounts.map((a) => a.id));
  const bought = (monthTx ?? [])
    .filter((t) => t.kind === "transfer" && t.to_account_id && principalIds.has(t.to_account_id))
    .reduce((s, t) => s + t.amount, 0);
  const boughtPct = buyPlan > 0 ? Math.min(100, (bought / buyPlan) * 100) : bought > 0 ? 100 : 0;

  const firstGot = rows.length ? new Date(rows[rows.length - 1].occurred_at) : null;
  const maxMonthly = Math.max(1, ...monthly.map((x) => x.v));
  const accName = (id: string | null) => (id ? acc.accounts.find((a) => a.id === id)?.name ?? "" : "");
  const needsSetup = !divCat || groupIds.length === 0;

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
              {!divCat ? "배당 카테고리를 먼저 골라 주세요" : "어떤 자산을 원금으로 볼지 골라 주세요"}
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
            <p className="cap">이번 달 살 금액</p>
            <p className="big num">{won(buyPlan)}원</p>
            <div style={{ marginTop: 12 }}><Bar pct={boughtPct} lv="gold" /></div>
            <p className="cap-s num" style={{ marginTop: 8 }}>
              {won(bought)}원 샀어요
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
                <span className="pill mute" style={{ marginLeft: 4 }}>{goal?.yield_mode === "trailing" ? "최근 12개월" : "직접 적음"}</span>
              </span>
            </div>
            <button type="button" className="btn primary l" style={{ marginTop: 12 }} onClick={() => openTx({ kind: "transfer" })}>
              이번 달 매수 기록하기
            </button>
          </section>
        </div>

        <div className="col">
          <section className="card">
            <p className="cap">달마다 받은 배당</p>
            {last12 > 0 ? (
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
            ) : (
              <p className="empty">아직 받은 배당이 없어요{divCat ? ` · ${josa(divCat.name, "으로", "로")} 기록하면 여기에 모여요` : ""}</p>
            )}
          </section>

          <div className="sec-head"><h2>최근 배당</h2></div>
          <section className="card tight">
            {rows.length ? rows.slice(0, 8).map((r) => (
              <div key={r.id} className="row">
                <IconTile name={divCat?.icon ?? "coins"} color={divCat?.color ?? "#9a6a12"} />
                <span className="main">
                  <span className="t">{r.memo || divCat?.name || "배당금"}</span>
                  <span className="s">{new Date(r.occurred_at).getMonth() + 1}월 {new Date(r.occurred_at).getDate()}일 · {accName(r.account_id) || hhmm(new Date(r.occurred_at))}</span>
                </span>
                <span className="amt num inc">+{won(r.amount)}원</span>
              </div>
            )) : <p className="empty">배당금을 수입으로 기록하면 여기에 쌓여요</p>}
          </section>
        </div>
      </div>

      <Sheet open={editing} onClose={() => setEditing(false)} label="배당 목표">
        {editing && <GoalForm goal={goal ?? null} cats={cats} groups={acc.groups} trailingPct={trailingPct} onDone={() => setEditing(false)} />}
      </Sheet>
    </main>
  );
}

function GoalForm({ goal, cats, groups, trailingPct, onDone }: {
  goal: DividendGoal | null; cats: Category[]; groups: { id: string; name: string; kind: "asset" | "debt" }[];
  trailingPct: number; onDone: () => void;
}) {
  const [monthly, setMonthly] = useState(goal?.target_monthly ?? DEFAULTS.target_monthly);
  const [date, setDate] = useState(goal?.target_date ? goal.target_date.slice(0, 7) : addMonths(monthKey(new Date()), DEFAULTS.months));
  const [mode, setMode] = useState<"manual" | "trailing">(goal?.yield_mode ?? "manual");
  const [pct, setPct] = useState(String(goal?.yield_pct ?? DEFAULTS.yield_pct));
  const [picked, setPicked] = useState<string[]>(goal?.principal_group_ids ?? []);
  const [catId, setCatId] = useState<string | null>(
    goal?.category_id ?? cats.find((c) => c.kind === "income" && !c.parent_id && c.name === "배당금")?.id ?? null,
  );
  const { run, busy } = useBusy();
  const toast = useToast();
  const incomeTops = cats.filter((c) => c.kind === "income" && !c.parent_id && (!c.hidden || c.id === catId));
  const assetGroups = groups.filter((g) => g.kind !== "debt");

  async function save() {
    const value = Number(pct);
    if (mode === "manual" && (!Number.isFinite(value) || value <= 0)) { toast("배당률을 적어 주세요"); return; }
    const ok = await run(() =>
      saveDividendGoal({
        target_monthly: monthly,
        target_date: `${date}-01`,
        yield_mode: mode,
        yield_pct: mode === "manual" ? value : Number(trailingPct.toFixed(2)),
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
      <Seg value={mode} onChange={setMode} options={[["manual", "직접 적기"], ["trailing", "최근 12개월"]]} />
      {mode === "manual" ? (
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 8 }}>
          <input className="input num" inputMode="decimal" style={{ flex: 1 }} value={pct} aria-label="연 배당률"
            onChange={(e) => setPct(e.target.value.replace(/[^\d.]/g, "").slice(0, 5))} />
          <span style={{ fontWeight: 600 }}>%</span>
        </div>
      ) : (
        <p className="cap-s num" style={{ marginTop: 8, lineHeight: 1.55 }}>
          지금 기록으로 계산하면 연 {trailingPct.toFixed(1)}%예요. 기록이 쌓이면 저절로 바뀌어요.
        </p>
      )}

      <p className="lbl">배당 원금으로 볼 자산</p>
      <div className="chips wrap">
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
