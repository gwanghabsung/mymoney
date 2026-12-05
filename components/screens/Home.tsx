"use client";

import Link from "next/link";
import { useState } from "react";
import { topOf, useBudgets, useCategories, useInboxCount, useMonthTx } from "@/lib/data";
import { dateKey, dayLabel, daysInMonth, monthKey, monthLabel, won } from "@/lib/format";
import { Icon, IconTile } from "../Icon";
import { InstallHint } from "../InstallHint";
import { MonthNav } from "../MonthNav";
import { TxRow } from "../TxList";
import { useOpenTx } from "../TxSheet";
import { Bar, Skeleton, level } from "../ui";

export function Home() {
  const [month, setMonth] = useState(monthKey(new Date()));
  const { data: txs } = useMonthTx(month);
  const { data: budgets } = useBudgets(month);
  const { data: cats } = useCategories();
  const { data: inbox } = useInboxCount();
  const open = useOpenTx();

  const isNow = month === monthKey(new Date());
  const loading = !txs || !budgets || !cats;

  const spent = (txs ?? []).filter((t) => t.kind === "expense").reduce((a, t) => a + t.amount, 0);
  const income = (txs ?? []).filter((t) => t.kind === "income").reduce((a, t) => a + t.amount, 0);

  const spentByTop = new Map<string, number>();
  for (const t of txs ?? []) {
    if (t.kind !== "expense") continue;
    const top = topOf(cats, t.category_id);
    if (top) spentByTop.set(top, (spentByTop.get(top) ?? 0) + t.amount);
  }
  const catBudgets = (budgets ?? []).filter((b) => b.category_id);
  const totalBudget = budgets?.find((b) => !b.category_id)?.amount ?? catBudgets.reduce((a, b) => a + b.amount, 0);
  const pct = totalBudget ? Math.round((spent / totalBudget) * 100) : 0;
  const left = totalBudget - spent;
  const today = new Date();
  const dim = daysInMonth(month);
  const daysLeft = isNow ? dim - today.getDate() + 1 : 0;

  const tops = (cats ?? []).filter((c) => !c.parent_id && c.kind === "expense" && !c.hidden);
  const budgetRows = catBudgets
    .map((b) => {
      const c = tops.find((x) => x.id === b.category_id);
      if (!c || c.is_fixed) return null;
      const s = spentByTop.get(c.id) ?? 0;
      return { c, spent: s, budget: b.amount, pct: Math.round((s / b.amount) * 100) };
    })
    .filter((x): x is NonNullable<typeof x> => !!x)
    .sort((a, b) => b.pct - a.pct);
  const fixed = tops.filter((c) => c.is_fixed);
  const fixedPaid = fixed.filter((c) => (spentByTop.get(c.id) ?? 0) > 0);
  const todayTx = isNow ? (txs ?? []).filter((t) => dateKey(new Date(t.occurred_at)) === dateKey(today)) : [];

  // 고정비(월세·관리비 같은 것)는 하루치로 나눠 쓰는 돈이 아니다. 하루 얘기에서는 빼고 생활비만 센다
  const fixedIds = new Set(fixed.map((c) => c.id));
  const isFixedTx = (categoryId: string | null) => {
    const top = topOf(cats, categoryId);
    return !!top && fixedIds.has(top);
  };
  const fixedSpent = fixed.reduce((a, c) => a + (spentByTop.get(c.id) ?? 0), 0);
  const fixedBudget = catBudgets
    .filter((b) => b.category_id && fixedIds.has(b.category_id))
    .reduce((a, b) => a + b.amount, 0);
  // 이달에 고정비로 나갈 전체: 예산을 적어 뒀으면 그 값, 안 적었으면 이미 나간 만큼
  const fixedAll = Math.max(fixedBudget, fixedSpent);

  const liveByDay = Array.from({ length: dim }, () => 0);
  for (const t of txs ?? []) {
    if (t.kind !== "expense" || isFixedTx(t.category_id)) continue;
    const d = new Date(t.occurred_at).getDate();
    if (d >= 1 && d <= dim) liveByDay[d - 1] += t.amount;
  }
  const lastDay = isNow ? today.getDate() : dim;
  const todayLive = isNow ? liveByDay[today.getDate() - 1] ?? 0 : 0;
  const prevLive = isNow && today.getDate() > 1 ? liveByDay[today.getDate() - 2] ?? 0 : null;
  const todayFixed = todayTx.reduce((a, t) => (t.kind === "expense" && isFixedTx(t.category_id) ? a + t.amount : a), 0);

  // 오늘 쓸 수 있는 돈은 하루 안에서 흔들리면 안 되니, 오늘 아침에 남아 있던 생활비를 남은 날로 나눈다
  const liveBeforeToday = totalBudget - fixedAll - (spent - fixedSpent) + todayLive;
  const limit = isNow && totalBudget > 0 && daysLeft > 0 && liveBeforeToday > 0
    ? Math.floor(liveBeforeToday / daysLeft)
    : 0;
  const overBy = todayLive - limit;
  const showFlow = !loading && liveByDay.slice(0, lastDay).some((v) => v > 0);

  return (
    <main className="page wide">
      <div className="topbar">
        <MonthNav month={month} onChange={setMonth} withYear={false} />
        <span className="mobile-only" style={{ display: "flex" }}>
          <Link className="icon-btn" href="/inbox" aria-label={`자동기록 ${inbox ?? 0}건`}>
            <Icon name="inbox" />
            {!!inbox && <span className="badge">{inbox}</span>}
          </Link>
          <Link className="icon-btn" href="/settings" aria-label="설정"><Icon name="settings" /></Link>
        </span>
      </div>

      <div className="cols lean daily">
      <div className="col">

      {loading ? <Skeleton h={300} /> : isNow && (
        <section className="card today ord-today">
          <div className="t-head">
            <p className="t-date"><b>{monthLabel(month)} {dayLabel(today)}</b> · 오늘 쓴 돈</p>
            {limit > 0 && (
              overBy > 0
                ? <span className="pill danger num">한도보다 {won(overBy)}원 더</span>
                : todayLive === 0
                  ? <span className="pill inc">한도 그대로 남았어요</span>
                  : <span className="pill mute num">한도의 {Math.round((todayLive / limit) * 100)}%</span>
            )}
          </div>
          <div className="t-sum">
            <p className="huge num">{won(todayLive)}원</p>
            {limit > 0 && (
              overBy > 0
                ? <p className="t-verdict danger num">하루 쓸 수 있는 돈 {won(limit)}원을 넘겼어요</p>
                : <p className="t-verdict num" style={{ color: "var(--ink2)" }}>오늘은 {won(-overBy)}원 더 쓸 수 있어요</p>
            )}
          </div>
          {todayFixed > 0 && <p className="t-extra num">고정비 {won(todayFixed)}원은 따로 나갔어요</p>}
          {limit > 0 && <Pace spent={todayLive} limit={limit} />}
          <div className="t-list">
            {todayTx.length
              ? todayTx.map((t) => <TxRow key={t.id} tx={t} />)
              : (
                <p className="empty num">
                  오늘은 아직 기록이 없어요
                  {!!prevLive && <><br />어제는 {won(prevLive)}원 썼어요</>}
                </p>
              )}
          </div>
          {todayTx.length > 0 && prevLive !== null && (
            <div className="day-tot">
              <span className="num">어제는 {won(prevLive)}원 썼어요</span>
              <b className="num">어제보다 {won(Math.abs(todayLive - prevLive))}원 {todayLive >= prevLive ? "더" : "덜"}</b>
            </div>
          )}
        </section>
      )}

      {showFlow && (
        <section className="card ord-flow">
          <div className="budget-line" style={{ marginBottom: 0 }}>
            <p className="cap">하루치 흐름</p>
            {limit > 0 && <span className="pill mute num">넘긴 날 {liveByDay.slice(0, lastDay).filter((v) => v > limit).length}일</span>}
          </div>
          <Flow days={liveByDay} limit={limit} lastDay={lastDay} nowDay={isNow ? today.getDate() : 0} />
          <div className="flow-note">
            {isNow && <span><i style={{ background: "var(--brand)" }} />오늘</span>}
            {limit > 0 && <span><i style={{ background: "var(--warn)" }} />한도를 넘긴 날</span>}
            {fixed.length > 0 && <span>고정비는 빼고 생활비만 셌어요</span>}
          </div>
        </section>
      )}

      </div>
      <div className="col">

      {loading ? <Skeleton h={260} /> : (
        <section className="card ord-month">
          <p className="cap">{monthLabel(month)}에 쓴 돈</p>
          <p className="big num">{won(spent)}원</p>
          <p className="cap num" style={{ marginTop: 10 }}>들어온 돈 <b className="inc" style={{ fontWeight: 600 }}>{won(income)}원</b></p>
          <div className="hr" />
          {totalBudget > 0 ? (
            <>
              <div className="budget-line">
                <span className="cap num">예산 {won(totalBudget)}원 중</span>
                <span className={`pill num ${level(pct) || "brand"}`}>{pct}% 썼어요</span>
              </div>
              <Bar pct={pct} lv={level(pct)} />
              <div className="ticks"><span style={{ left: "50%" }}>50</span><span style={{ left: "75%" }}>75</span><span style={{ left: "90%" }}>90</span></div>
              <div className="left-box">
                <div>
                  <p className="cap-s">{left >= 0 ? "남은 예산" : "넘은 금액"}</p>
                  <p className={`mid num${left < 0 ? " danger" : ""}`}>{won(Math.abs(left))}원</p>
                </div>
                {isNow && left > 0 && (
                  <p className="cap-s num" style={{ textAlign: "right" }}>
                    {daysLeft}일 남았어요
                    {limit > 0 && <><br /><b style={{ color: "var(--ink)", fontWeight: 600 }}>하루 {won(limit)}원</b>씩 쓸 수 있어요</>}
                  </p>
                )}
              </div>
            </>
          ) : (
            <Link href="/settings/budget" className="row" style={{ padding: 0 }}>
              <span className="main"><span className="t" style={{ fontSize: 15 }}>예산을 정하면 얼마 남았는지 보여 드려요</span></span>
              <span className="pill brand">예산 정하기</span>
            </Link>
          )}
        </section>
      )}

      <div className="ord-install"><InstallHint /></div>

      {!loading && budgetRows.length > 0 && (
        <div className="ord-cat">
          <div className="sec-head">
            <h2>카테고리 예산</h2>
            <Link className="link" href="/settings/budget">바꾸기<Icon name="chevron-right" /></Link>
          </div>
          <section className="card" style={{ padding: "8px 20px 14px" }}>
            {budgetRows.slice(0, 4).map((r) => (
              <Link key={r.c.id} href={`/stats/category/${r.c.id}?m=${month}`} className="cb-row">
                <div className="top">
                  <IconTile name={r.c.icon} color={r.c.color} small />
                  <div>
                    <p className="t">{r.c.name}</p>
                    <p className="s num">{won(r.spent)} / {won(r.budget)}원</p>
                  </div>
                  <span className={`pct num ${level(r.pct)}`}>{r.pct}%</span>
                </div>
                <Bar pct={r.pct} lv={level(r.pct)} thin />
              </Link>
            ))}
            {fixed.length > 0 && (
              <div className="fixed-row">
                <Icon name="circle-check" />
                {fixedPaid.length === fixed.length
                  ? `고정비 ${fixed.length}개는 다 냈어요 · ${fixed.map((c) => c.name).join(", ")}`
                  : `고정비 ${fixed.length}개 중 ${fixedPaid.length}개 냈어요 · 남은 것 ${fixed.filter((c) => !fixedPaid.includes(c)).map((c) => c.name).join(", ")}`}
              </div>
            )}
          </section>
        </div>
      )}

      {!!inbox && (
        <Link href="/inbox" className="notice ord-inbox">
          <IconTile name="inbox" color="#1e3a64" small />
          <span style={{ flex: 1 }}>
            <span style={{ display: "block", fontSize: 15, fontWeight: 600 }}>자동기록 {inbox}건이 확인을 기다려요</span>
          </span>
          <Icon name="chevron-right" className="chev" />
        </Link>
      )}

      </div>
      </div>

      <button type="button" className="fab" aria-label="기록하기" onClick={() => open()}><Icon name="plus" /></button>
    </main>
  );
}

/** 오늘 쓴 돈을 하루 한도에 견준다. 한도 자리에 눈금을 세우고, 넘긴 만큼만 빨갛게 */
function Pace({ spent, limit }: { spent: number; limit: number }) {
  const scale = Math.max(spent, limit) * 1.18;
  const over = spent > limit;
  const at = (n: number) => `${((n / scale) * 100).toFixed(2)}%`;
  return (
    <div className="pace">
      <span className="pace-mark" style={{ left: at(limit) }} />
      <div className="pace-track">
        <i className={over ? "over" : undefined} style={{ width: at(spent) }} />
        {over && <u style={{ width: at(limit) }} />}
      </div>
      <p className="pace-legend">
        <span>오늘 쓴 돈 <b className="num">{won(spent)}원</b></span>
        <span>하루 한도 <b className="num">{won(limit)}원</b></span>
      </p>
    </div>
  );
}

/** 한 달치 하루 생활비 막대. 한도 선을 넘긴 날은 따로 칠한다 */
function Flow({ days, limit, lastDay, nowDay }: { days: number[]; limit: number; lastDay: number; nowDay: number }) {
  const scale = Math.max(...days.slice(0, lastDay), limit) * 1.14 || 1;
  const ticks = [1, 5, 10, 15, 20, 25, days.length].filter((d, i, a) => a.indexOf(d) === i && d <= days.length);
  return (
    <>
      <div className="flow">
        <div className="flow-g">
          {days.map((v, i) => {
            const d = i + 1;
            if (d > lastDay) return <span key={d} className="none" />;
            const cls = d === nowDay ? "now" : limit > 0 && v > limit ? "over" : "";
            return <span key={d} className={cls} style={{ height: `${((v / scale) * 100).toFixed(1)}%`, animationDelay: `${d * 20}ms` }} />;
          })}
        </div>
        {limit > 0 && (
          <div className="flow-line" style={{ bottom: `${((limit / scale) * 100).toFixed(1)}%` }}>
            <em className="num">하루 {won(limit)}원</em>
          </div>
        )}
      </div>
      <div className="flow-x num">
        {ticks.map((d, i) => (
          <span key={d} style={i === 0 || i === ticks.length - 1 ? undefined : { left: `${(((d - 0.5) / days.length) * 100).toFixed(1)}%` }}>{d}</span>
        ))}
      </div>
    </>
  );
}
