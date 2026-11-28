"use client";

import Link from "next/link";
import { useState } from "react";
import { useCategories, useTotals } from "@/lib/data";
import { addMonths, monthKey, monthLabel, pad, short, won } from "@/lib/format";
import type { Category, Total } from "@/lib/types";
import { CHART_COLORS, Donut, LineChart, REST_COLOR } from "../charts";
import { Icon, IconTile } from "../Icon";
import { MonthNav, YearNav } from "../MonthNav";
import { Seg, Skeleton } from "../ui";
import { ReportBanner } from "./Report";

/** 큰 카테고리별 합계 */
export function sumByTop(rows: Total[], kind: "expense" | "income", month?: string) {
  const m = new Map<string, number>();
  for (const r of rows) {
    if (r.kind !== kind || (month && r.month !== month) || !r.parent_category_id) continue;
    m.set(r.parent_category_id, (m.get(r.parent_category_id) ?? 0) + r.total);
  }
  return m;
}

export function Stats() {
  const [tab, setTab] = useState<"month" | "year">("month");
  const [month, setMonth] = useState(monthKey(new Date()));
  const [year, setYear] = useState(new Date().getFullYear());
  return (
    <main className="page wide">
      <div className="topbar">
        {tab === "month" ? <MonthNav month={month} onChange={setMonth} /> : <YearNav year={year} onChange={setYear} />}
      </div>
      <Seg value={tab} onChange={setTab} options={[["month", "월간"], ["year", "연간"]]} />
      <div style={{ height: 14 }} />
      {tab === "month" ? <MonthStats month={month} /> : <YearStats year={year} />}
    </main>
  );
}

function MonthStats({ month }: { month: string }) {
  const prev = addMonths(month, -1);
  const { data: rows } = useTotals(prev, addMonths(month, 1));
  const { data: cats } = useCategories();
  const [noFixed, setNoFixed] = useState(false);
  if (!rows || !cats) return <Skeleton h={320} />;

  const byId = new Map(cats.map((c) => [c.id, c]));
  const cur = sumByTop(rows, "expense", month);
  const last = sumByTop(rows, "expense", prev);
  const list = [...cur.entries()]
    .map(([id, v]) => ({ c: byId.get(id), v, last: last.get(id) ?? 0 }))
    .filter((x): x is { c: Category; v: number; last: number } => !!x.c && (!noFixed || !x.c.is_fixed))
    .sort((a, b) => b.v - a.v);
  const total = list.reduce((a, x) => a + x.v, 0);
  const lastTotal = [...last.entries()].filter(([id]) => !noFixed || !byId.get(id)?.is_fixed).reduce((a, [, v]) => a + v, 0);
  const diff = total - lastTotal;
  const top5 = list.slice(0, 5);
  const rest = list.slice(5).reduce((a, x) => a + x.v, 0);

  return (
    <>
    <ReportBanner month={month} />
    <div className="cols">
      <div className="col">
      <section className="card">
        <p className="cap">{monthLabel(month)} 지출{noFixed ? " (고정비 빼고)" : ""}</p>
        <p className="big num">{won(total)}원</p>
        {lastTotal > 0 && diff !== 0 && (
          <p className={`compare num ${diff < 0 ? "inc" : ""}`} style={diff > 0 ? { color: "var(--ink2)" } : undefined}>
            <Icon name={diff < 0 ? "arrow-down" : "arrow-up"} />지난달보다 {won(Math.abs(diff))}원 {diff < 0 ? "덜" : "더"} 썼어요
          </p>
        )}
        {total > 0 ? (
          <div className="donut-wrap">
            <Donut label="카테고리 비율" parts={[...top5.map((x, i) => ({ value: x.v, color: CHART_COLORS[i] })), ...(rest ? [{ value: rest, color: REST_COLOR }] : [])]} />
            <div className="legend">
              {top5.map((x, i) => <div key={x.c.id}><i style={{ background: CHART_COLORS[i] }} />{x.c.name}<b>{Math.round((x.v / total) * 100)}%</b></div>)}
              {rest > 0 && <div><i style={{ background: REST_COLOR }} />나머지 {list.length - 5}개<b>{Math.round((rest / total) * 100)}%</b></div>}
            </div>
          </div>
        ) : <p className="empty">이 달에는 지출 기록이 없어요</p>}
      </section>
      <div className="chips" style={{ margin: "4px -16px 10px" }}>
        <button type="button" className={`chip${!noFixed ? " on" : ""}`} onClick={() => setNoFixed(false)}>고정비 포함</button>
        <button type="button" className={`chip${noFixed ? " on" : ""}`} onClick={() => setNoFixed(true)}>고정비 빼고 보기</button>
      </div>
      </div>
      <div className="col">
      {list.length > 0 && (
        <section className="card tight">
          {list.map((x) => {
            const d = x.v - x.last;
            return (
              <Link key={x.c.id} href={`/stats/category/${x.c.id}?m=${month}`} className="row">
                <IconTile name={x.c.icon} color={x.c.color} />
                <span className="main"><span className="t">{x.c.name}</span><span className="s num">{((x.v / total) * 100).toFixed(1)}%</span></span>
                <span className="amt num">
                  {won(x.v)}원
                  <small style={d < 0 ? { color: "var(--income)" } : undefined}>{d === 0 ? "지난달과 같아요" : `지난달 ${d > 0 ? "+" : "-"}${won(Math.abs(d))}원`}</small>
                </span>
                <Icon name="chevron-right" className="chev" />
              </Link>
            );
          })}
        </section>
      )}
      </div>
    </div>
    </>
  );
}

function YearStats({ year }: { year: number }) {
  const { data: rows } = useTotals(`${year}-01`, `${year + 1}-01`);
  const { data: cats } = useCategories();
  if (!rows || !cats) return <Skeleton h={320} />;

  const now = new Date();
  const lastIdx = year === now.getFullYear() ? now.getMonth() : 11;
  const monthOf = (i: number) => `${year}-${pad(i + 1)}`;
  const sumKind = (kind: string, m: string) => rows.filter((r) => r.kind === kind && r.month === m).reduce((a, r) => a + r.total, 0);
  const inc = Array.from({ length: 12 }, (_, i) => (i <= lastIdx ? sumKind("income", monthOf(i)) : null));
  const exp = Array.from({ length: 12 }, (_, i) => (i <= lastIdx ? sumKind("expense", monthOf(i)) : null));
  const ti = inc.reduce<number>((a, v) => a + (v ?? 0), 0);
  const te = exp.reduce<number>((a, v) => a + (v ?? 0), 0);
  const saved = ti - te;
  const byId = new Map(cats.map((c) => [c.id, c]));
  const tops = [...sumByTop(rows, "expense").entries()].map(([id, v]) => ({ c: byId.get(id), v })).filter((x): x is { c: Category; v: number } => !!x.c).sort((a, b) => b.v - a.v).slice(0, 5);

  return (
    <div className="cols lean">
      <div className="col">
      <section className="card">
        <p className="cap">{year}년 남긴 돈</p>
        <p className={`big num${saved < 0 ? " danger" : ""}`}>{won(saved)}원</p>
        {ti > 0 && <p className="cap-s num" style={{ marginTop: 4 }}>수입의 {Math.round((saved / ti) * 100)}%를 남겼어요 · 1월부터 {lastIdx + 1}월까지</p>}
        <LineChart label={`${year}년 달마다 수입과 지출`} sel={lastIdx}
          series={[{ values: inc, color: "var(--income)" }, { values: exp, color: "var(--brand)", area: true, tip: true }]} />
        <div className="key">
          <span><i style={{ background: "var(--income)" }} />수입</span>
          <span><i style={{ background: "var(--brand)" }} />지출</span>
        </div>
      </section>
      <section className="table3 num">
        <div><span>수입</span><b className="inc">{short(ti)}원</b></div>
        <div><span>지출</span><b>{short(te)}원</b></div>
        <div><span>월 평균 지출</span><b>{short(te / (lastIdx + 1))}원</b></div>
      </section>
      </div>
      <div className="col">
      {tops.length > 0 && (
        <>
          <div className="sec-head"><h2>올해 많이 쓴 곳</h2></div>
          <section className="card tight">
            {tops.map((x) => (
              <Link key={x.c.id} href={`/stats/category/${x.c.id}?m=${monthOf(lastIdx)}`} className="row">
                <IconTile name={x.c.icon} color={x.c.color} />
                <span className="main"><span className="t">{x.c.name}</span><span className="s num">{((x.v / te) * 100).toFixed(1)}%</span></span>
                <span className="amt num">{won(x.v)}원</span>
                <Icon name="chevron-right" className="chev" />
              </Link>
            ))}
          </section>
        </>
      )}
      </div>
    </div>
  );
}
