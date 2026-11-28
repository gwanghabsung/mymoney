"use client";

import Link from "next/link";
import { useState } from "react";
import { topOf, useBudgets, useCategories, useInboxCount, useMonthTx } from "@/lib/data";
import { dateKey, daysInMonth, monthKey, monthLabel, won } from "@/lib/format";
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
  const daysLeft = isNow ? daysInMonth(month) - today.getDate() + 1 : 0;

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
  const todayNet = todayTx.reduce((a, t) => a + (t.kind === "expense" ? -t.amount : t.kind === "income" ? t.amount : 0), 0);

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

      <div className="cols lean">
      <div className="col">
      {loading ? <Skeleton h={260} /> : (
        <section className="card">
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
                    {daysLeft}일 남았어요<br />
                    <b style={{ color: "var(--ink)", fontWeight: 600 }}>하루 {won(Math.floor(left / daysLeft))}원</b>씩 쓸 수 있어요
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

      <InstallHint />

      {!!inbox && (
        <Link href="/inbox" className="notice">
          <IconTile name="inbox" color="#1e3a64" small />
          <span style={{ flex: 1 }}>
            <span style={{ display: "block", fontSize: 15, fontWeight: 600 }}>자동기록 {inbox}건이 확인을 기다려요</span>
          </span>
          <Icon name="chevron-right" className="chev" />
        </Link>
      )}

      </div>
      <div className="col">
      {!loading && budgetRows.length > 0 && (
        <>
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
        </>
      )}

      {isNow && (
        <>
          <div className="sec-head">
            <h2>오늘</h2>
            {todayTx.length > 0 && <span className="cap num">{todayNet > 0 ? "+" : todayNet < 0 ? "-" : ""}{won(Math.abs(todayNet))}원</span>}
          </div>
          <section className="card tight">
            {todayTx.length ? todayTx.map((t) => <TxRow key={t.id} tx={t} />) : <p className="empty">오늘은 아직 기록이 없어요</p>}
          </section>
        </>
      )}

      </div>
      </div>

      <button type="button" className="fab" aria-label="기록하기" onClick={() => open()}><Icon name="plus" /></button>
    </main>
  );
}
