"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { topOf, useBudgets, useCategories, useMonthTx, useTotals } from "@/lib/data";
import { monthKey, monthLabel, pad, parseMonth, won } from "@/lib/format";
import { CHART_COLORS, LineChart, REST_COLOR } from "../charts";
import { DayGroups } from "../TxList";
import { Bar, Skeleton, level } from "../ui";
import { BackBar } from "./Settings";

export function CategoryDetail({ id }: { id: string }) {
  const params = useSearchParams();
  const now = monthKey(new Date());
  const initial = params.get("m") && /^\d{4}-\d{2}$/.test(params.get("m")!) ? params.get("m")! : now;
  const [month, setMonth] = useState(initial);
  const [subFilter, setSubFilter] = useState<string | null>(null);
  const { y } = parseMonth(month);

  const { data: cats } = useCategories();
  const { data: rows } = useTotals(`${y}-01`, `${y + 1}-01`);
  const { data: budgets } = useBudgets(month);
  const { data: txs } = useMonthTx(month);

  const cat = cats?.find((c) => c.id === id);
  if (!cats || !rows) return <main className="page"><BackBar title="카테고리" /><Skeleton h={300} /></main>;
  if (!cat) return <main className="page"><BackBar title="카테고리" /><p className="empty">카테고리를 찾지 못했어요</p></main>;

  const lastIdx = y === new Date().getFullYear() ? new Date().getMonth() : 11;
  const mine = rows.filter((r) => r.parent_category_id === id && r.kind === cat.kind);
  const perMonth = Array.from({ length: 12 }, (_, i) =>
    i <= lastIdx ? mine.filter((r) => r.month === `${y}-${pad(i + 1)}`).reduce((a, r) => a + r.total, 0) : null,
  );
  const yearTotal = perMonth.reduce<number>((a, v) => a + (v ?? 0), 0);
  const sel = parseMonth(month).m - 1;
  const monthTotal = perMonth[sel] ?? 0;
  const budget = budgets?.find((b) => b.category_id === id)?.amount ?? 0;
  const pct = budget ? Math.round((monthTotal / budget) * 100) : 0;

  const subs = cats.filter((c) => c.parent_id === id);
  const subRows = subs
    .map((s) => ({ s, v: mine.filter((r) => r.month === month && r.category_id === s.id).reduce((a, r) => a + r.total, 0) }))
    .filter((x) => x.v > 0)
    .sort((a, b) => b.v - a.v);
  const unsorted = mine.filter((r) => r.month === month && r.category_id === id).reduce((a, r) => a + r.total, 0);
  const subTotal = subRows.reduce((a, x) => a + x.v, 0) + unsorted;

  const monthTx = (txs ?? []).filter((t) => t.kind === cat.kind && topOf(cats, t.category_id) === id);
  const shownTx = subFilter === null ? monthTx : subFilter === "none" ? monthTx.filter((t) => t.category_id === id) : monthTx.filter((t) => t.category_id === subFilter);
  const pick = (i: number) => { if (i <= lastIdx) { setMonth(`${y}-${pad(i + 1)}`); setSubFilter(null); } };

  return (
    <main className="page wide">
      <BackBar title={cat.name} />
      <div className="cols">
      <div className="col">
      <section className="card">
        <p className="cap">{y}년 {cat.name}</p>
        <p className="big num">{won(yearTotal)}원</p>
        <p className="cap-s num" style={{ marginTop: 4 }}>한 달 평균 {won(Math.round(yearTotal / (lastIdx + 1)))}원 · 1월부터 {lastIdx + 1}월까지</p>
        <LineChart label={`${y}년 달마다 ${cat.name}`} sel={sel} zoom onPick={pick}
          series={[{ values: perMonth, color: cat.color, area: true, tip: true }]} />
      </section>

      <div className="chips">
        {Array.from({ length: lastIdx + 1 }, (_, i) => lastIdx - i).map((i) => (
          <button key={i} type="button" className={`chip${i === sel ? " on" : ""}`} onClick={() => pick(i)}>{i + 1}월</button>
        ))}
      </div>

      <div className="sec-head">
        <h2>{monthLabel(month)} {cat.name}</h2>
        <span className="cap num">{won(monthTotal)}원 · {monthTx.length}건</span>
      </div>

      {budget > 0 && (
        <section className="card" style={{ padding: "14px 20px" }}>
          <div className="budget-line" style={{ marginBottom: 10 }}>
            <span className="cap num">예산 {won(budget)}원 중</span>
            <span className={`pill num ${level(pct) || "brand"}`}>{pct}% 썼어요</span>
          </div>
          <Bar pct={pct} lv={level(pct)} thin />
        </section>
      )}

      {subRows.length > 0 && (
        <>
          <section className="card" style={{ padding: "16px 20px 8px" }}>
            <p className="cap">세부 카테고리</p>
            <div className="stack" style={{ marginTop: 12 }}>
              {subRows.map((x, i) => <i key={x.s.id} style={{ flex: `${x.v} 0 0`, background: CHART_COLORS[i % CHART_COLORS.length] }} />)}
              {unsorted > 0 && <i style={{ flex: `${unsorted} 0 0`, background: REST_COLOR }} />}
            </div>
            <div style={{ marginTop: 6 }}>
              {subRows.map((x, i) => (
                <div key={x.s.id} className="plan-row num" style={{ padding: "8px 0" }}>
                  <span className="k"><i style={{ width: 8, height: 8, borderRadius: 3, background: CHART_COLORS[i % CHART_COLORS.length] }} />{x.s.name}</span>
                  <span className="v">{won(x.v)}원 <span style={{ color: "var(--ink3)", fontWeight: 500, fontSize: 13, marginLeft: 4 }}>{Math.round((x.v / subTotal) * 100)}%</span></span>
                </div>
              ))}
              {unsorted > 0 && (
                <div className="plan-row num" style={{ padding: "8px 0" }}>
                  <span className="k"><i style={{ width: 8, height: 8, borderRadius: 3, background: REST_COLOR }} />세부 안 고름</span>
                  <span className="v">{won(unsorted)}원 <span style={{ color: "var(--ink3)", fontWeight: 500, fontSize: 13, marginLeft: 4 }}>{Math.round((unsorted / subTotal) * 100)}%</span></span>
                </div>
              )}
            </div>
          </section>
        </>
      )}
      </div>
      <div className="col">
      {subRows.length > 0 && (
        <>
          <div className="chips" style={{ marginTop: 4 }}>
            <button type="button" className={`chip${subFilter === null ? " on" : ""}`} onClick={() => setSubFilter(null)}>전체</button>
            {subRows.map((x) => (
              <button key={x.s.id} type="button" className={`chip${subFilter === x.s.id ? " on" : ""}`} onClick={() => setSubFilter(x.s.id)}>{x.s.name}</button>
            ))}
            {unsorted > 0 && <button type="button" className={`chip${subFilter === "none" ? " on" : ""}`} onClick={() => setSubFilter("none")}>세부 안 고름</button>}
          </div>
        </>
      )}

      {!txs ? <Skeleton h={200} /> : <DayGroups txs={shownTx} empty={`${monthLabel(month)}에는 ${cat.name} 기록이 없어요`} />}
      </div>
      </div>
    </main>
  );
}
