"use client";

import Link from "next/link";
import { useState } from "react";
import { byId, useCategories, useMonthTotals, useRangeTotals, useTotals, useTxSpan } from "@/lib/data";
import { addMonths, dateKey, monthKey, monthLabel, monthStart, pad, parseMonth, short, won } from "@/lib/format";
import type { Category } from "@/lib/types";
import { CHART_COLORS, Donut, LineChart, REST_COLOR } from "../charts";
import { Icon, IconTile } from "../Icon";
import { MonthNav, YearNav } from "../MonthNav";
import { Seg, Skeleton } from "../ui";
import { ReportBanner } from "./Report";

type TopRow = { kind: string; month?: string; parent_category_id: string | null; total: number };

/** 큰 카테고리별 합계. month 를 주면 그 달만 */
export function sumByTop(rows: TopRow[], kind: "expense" | "income", month?: string) {
  const m = new Map<string, number>();
  for (const r of rows) {
    if (r.kind !== kind || (month && r.month !== month) || !r.parent_category_id) continue;
    m.set(r.parent_category_id, (m.get(r.parent_category_id) ?? 0) + r.total);
  }
  return m;
}

type Tab = "month" | "year" | "all" | "range";

export function Stats() {
  const today = new Date();
  const [tab, setTab] = useState<Tab>("month");
  const [month, setMonth] = useState(monthKey(today));
  const [year, setYear] = useState(today.getFullYear());
  const [from, setFrom] = useState(dateKey(monthStart(addMonths(monthKey(today), -2))));
  const [to, setTo] = useState(dateKey(today));

  return (
    <main className="page wide">
      <div className="topbar">
        {tab === "month" && <MonthNav month={month} onChange={setMonth} />}
        {tab === "year" && <YearNav year={year} onChange={setYear} />}
        {tab === "all" && <h1>전체 기록</h1>}
        {tab === "range" && <h1>기간으로 보기</h1>}
      </div>
      <Seg value={tab} onChange={setTab}
        options={[["month", "월간"], ["year", "연간"], ["all", "전체"], ["range", "기간"]]} />

      {tab === "range" && (
        <div className="kv-2" style={{ marginTop: 12 }}>
          <div>
            <label className="lbl" htmlFor="st-from" style={{ marginTop: 0 }}>부터</label>
            <input id="st-from" className="input" type="date" value={from} max={to}
              onChange={(e) => e.target.value && setFrom(e.target.value)} />
          </div>
          <div>
            <label className="lbl" htmlFor="st-to" style={{ marginTop: 0 }}>까지</label>
            <input id="st-to" className="input" type="date" value={to} min={from}
              onChange={(e) => e.target.value && setTo(e.target.value)} />
          </div>
        </div>
      )}

      <div style={{ height: 14 }} />
      {tab === "month" && <MonthStats month={month} />}
      {tab === "year" && <YearStats year={year} />}
      {tab === "all" && <AllStats />}
      {tab === "range" && <RangeStats from={from} to={to} title="고른 기간" />}
    </main>
  );
}

/** 첫 기록부터 오늘까지 */
function AllStats() {
  const { data: span } = useTxSpan();
  if (!span) return <Skeleton h={320} />;
  if (!span.first_on) {
    return <section className="card"><p className="empty" style={{ padding: "32px 8px" }}>아직 기록이 없어요</p></section>;
  }
  return <RangeStats from={span.first_on} to={dateKey(new Date())} title="지금까지" count={span.cnt} />;
}

/** 날짜 범위를 통째로 본다. 달로 나누지 않고 서버에서 한 번에 더해서 기록이 많아도 괜찮다 */
function RangeStats({ from, to, title, count }: { from: string; to: string; title: string; count?: number }) {
  // 끝날도 넣어서 보려고 하루 뒤까지 센다
  const next = dateKey(new Date(new Date(`${to}T00:00:00`).getTime() + 86400000));
  const { data: rows } = useRangeTotals(from, next);
  const { data: months } = useMonthTotals(from, next);
  const { data: cats } = useCategories();
  if (!rows || !months || !cats) return <Skeleton h={320} />;

  const sumKind = (k: string) => rows.filter((r) => r.kind === k).reduce((a, r) => a + r.total, 0);
  const ti = sumKind("income");
  const te = sumKind("expense");
  const saved = ti - te;
  const days = Math.max(1, Math.round((new Date(`${to}T00:00:00`).getTime() - new Date(`${from}T00:00:00`).getTime()) / 86400000) + 1);
  const cnt = count ?? rows.reduce((a, r) => a + r.cnt, 0);

  const byCat = byId(cats);
  const list = [...sumByTop(rows, "expense").entries()]
    .map(([id, v]) => ({ c: byCat.get(id), v }))
    .filter((x): x is { c: Category; v: number } => !!x.c)
    .sort((a, b) => b.v - a.v);
  const tops = list.slice(0, 8);

  const keys: string[] = [];
  const lastKey = monthKey(new Date(`${to}T00:00:00`));
  for (let m = monthKey(new Date(`${from}T00:00:00`)); m <= lastKey; m = addMonths(m, 1)) keys.push(m);
  const monthMap = new Map(months.map((r) => [`${r.kind}|${r.month}`, r.total]));
  const byMonth = (k: string, m: string) => monthMap.get(`${k}|${m}`) ?? 0;
  const showLine = keys.length >= 2 && keys.length <= 36;
  const monthText = (m: string) => { const { y, m: mm } = parseMonth(m); return `${y}년 ${mm}월`; };
  const span = `${monthText(keys[0])}부터 ${monthText(keys[keys.length - 1])}까지`;

  return (
    <div className="cols lean">
      <div className="col">
        <section className="card">
          <p className="cap">{title} 남긴 돈</p>
          <p className={`big num${saved < 0 ? " danger" : ""}`}>{won(saved)}원</p>
          <p className="cap-s num" style={{ marginTop: 6, lineHeight: 1.6 }}>
            {ti > 0 && <>수입의 {Math.round((saved / ti) * 100)}%를 남겼어요 · </>}
            {days}일 · 기록 {won(cnt)}건
          </p>
          {showLine && (
            <>
              <LineChart label={`${title} 달마다 수입과 지출`} sel={keys.length - 1} labels={keys.map((m) => `${parseMonth(m).m}월`)}
                series={[
                  { values: keys.map((m) => byMonth("income", m)), color: "var(--income)" },
                  { values: keys.map((m) => byMonth("expense", m)), color: "var(--brand)", area: true, tip: true },
                ]} />
              <div className="key">
                <span><i style={{ background: "var(--income)" }} />수입</span>
                <span><i style={{ background: "var(--brand)" }} />지출</span>
              </div>
              <p className="cap-s num center" style={{ marginTop: 6 }}>{span}</p>
            </>
          )}
        </section>
        <section className="table3 num">
          <div><span>수입</span><b className="inc">{short(ti)}원</b></div>
          <div><span>지출</span><b className="danger">{short(te)}원</b></div>
          <div><span>달 평균 지출</span><b>{short(te / Math.max(1, keys.length))}원</b></div>
        </section>
      </div>

      <div className="col">
        {tops.length > 0 ? (
          <>
            <div className="sec-head"><h2>많이 쓴 곳</h2><span className="cap">모두 {list.length}개</span></div>
            <section className="card tight">
              {tops.map((x) => (
                <Link key={x.c.id} href={`/stats/category/${x.c.id}?m=${lastKey}`} className="row">
                  <IconTile name={x.c.icon} color={x.c.color} />
                  <span className="main">
                    <span className="t">{x.c.name}</span>
                    <span className="s num">{te > 0 ? ((x.v / te) * 100).toFixed(1) : "0.0"}%</span>
                  </span>
                  <span className="amt num">{won(x.v)}원</span>
                  <Icon name="chevron-right" className="chev" />
                </Link>
              ))}
            </section>
          </>
        ) : <section className="card"><p className="empty">이 기간에는 지출 기록이 없어요</p></section>}
      </div>
    </div>
  );
}

function MonthStats({ month }: { month: string }) {
  const prev = addMonths(month, -1);
  const { data: rows } = useTotals(prev, addMonths(month, 1));
  const { data: cats } = useCategories();
  const [noFixed, setNoFixed] = useState(false);
  if (!rows || !cats) return <Skeleton h={320} />;

  const byCat = byId(cats);
  const cur = sumByTop(rows, "expense", month);
  const last = sumByTop(rows, "expense", prev);
  const list = [...cur.entries()]
    .map(([id, v]) => ({ c: byCat.get(id), v, last: last.get(id) ?? 0 }))
    .filter((x): x is { c: Category; v: number; last: number } => !!x.c && (!noFixed || !x.c.is_fixed))
    .sort((a, b) => b.v - a.v);
  const total = list.reduce((a, x) => a + x.v, 0);
  const lastTotal = [...last.entries()].filter(([id]) => !noFixed || !byCat.get(id)?.is_fixed).reduce((a, [, v]) => a + v, 0);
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
  const sums = new Map<string, number>();
  for (const r of rows) sums.set(`${r.kind}|${r.month}`, (sums.get(`${r.kind}|${r.month}`) ?? 0) + r.total);
  const sumKind = (kind: string, m: string) => sums.get(`${kind}|${m}`) ?? 0;
  const inc = Array.from({ length: 12 }, (_, i) => (i <= lastIdx ? sumKind("income", monthOf(i)) : null));
  const exp = Array.from({ length: 12 }, (_, i) => (i <= lastIdx ? sumKind("expense", monthOf(i)) : null));
  const ti = inc.reduce<number>((a, v) => a + (v ?? 0), 0);
  const te = exp.reduce<number>((a, v) => a + (v ?? 0), 0);
  const saved = ti - te;
  const byCat = byId(cats);
  const tops = [...sumByTop(rows, "expense").entries()].map(([id, v]) => ({ c: byCat.get(id), v })).filter((x): x is { c: Category; v: number } => !!x.c).sort((a, b) => b.v - a.v).slice(0, 5);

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
