"use client";

import { useState } from "react";
import Link from "next/link";
import { useAccounts, useCategories, useUtility } from "@/lib/data";
import { monthLabel, won } from "@/lib/format";
import { priceChange, spanOf, type UtilGroup, type UtilRow, type Utility } from "@/lib/utility";
import { RuleForm } from "../RuleForm";
import { Icon, IconTile } from "../Icon";
import { useOpenTx } from "../TxSheet";
import { Sheet, Skeleton } from "../ui";
import { BackBar } from "./Settings";

const item = (id: string) => `/settings/recurring/item/${id}`;

/** 지난달과 견준 변화 한 칸 */
export function Delta({ row }: { row: UtilRow }) {
  if (!row.recorded) return <span className="delta soon">예정</span>;
  if (!row.prev) return null;
  const diff = row.now - row.prev;
  if (!diff) return <span className="delta flat">그대로</span>;
  return (
    <span className={`delta ${diff > 0 ? "up" : "down"} num`}>
      <Icon name={diff > 0 ? "arrow-up" : "arrow-down"} />{won(Math.abs(diff))}
    </span>
  );
}

/** 달마다 얼마였는지. 마지막 칸이 이번 달 */
function MonthBars({ months, values }: { months: string[]; values: number[] }) {
  const top = Math.max(...values, 1);
  return (
    <>
      <div className="mbars plain">
        {values.map((v, i) => (
          <i key={months[i]} className={i === values.length - 1 ? "cur" : undefined}
            style={{ height: `${Math.max(4, (v / top) * 100)}%` }} />
        ))}
      </div>
      <div className="mlab">
        {months.map((m, i) => (
          <span key={m} className={i === months.length - 1 ? "cur" : undefined}>{monthLabel(m)}</span>
        ))}
      </div>
    </>
  );
}

/** 이번 달 관리비 전체와, 지난달보다 무엇이 얼마나 달라졌는지 */
function Summary({ u, bars }: { u: Utility; bars?: boolean }) {
  const diff = u.prev ? u.amount - u.prev : 0;
  // 가장 많이 달라진 항목 하나만 짚는다
  const moved = u.groups.flatMap((g) => g.rows)
    .filter((r) => r.recorded && r.prev > 0 && r.now !== r.prev)
    .sort((a, b) => Math.abs(b.now - b.prev) - Math.abs(a.now - a.prev))[0];

  return (
    <section className="card">
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
        <div style={{ minWidth: 0 }}>
          <p className="cap">집에 매달 들어가는 돈</p>
          <p className="big num">{won(u.amount)}원</p>
        </div>
        {!!diff && (
          <span className={`delta ${diff > 0 ? "up" : "down"} num`} style={{ marginTop: 22 }}>
            <Icon name={diff > 0 ? "arrow-up" : "arrow-down"} />{won(Math.abs(diff))}원
          </span>
        )}
      </div>

      {!!u.prev && (
        <p className="cap-s num" style={{ marginTop: 6, lineHeight: 1.6 }}>
          {diff === 0 ? "지난달과 같아요." : `지난달보다 ${won(Math.abs(diff))}원 ${diff > 0 ? "많아요" : "적어요"}.`}
          {moved && ` ${moved.name}가 ${won(Math.abs(moved.now - moved.prev))}원 ${moved.now > moved.prev ? "올랐어요" : "내렸어요"}.`}
        </p>
      )}

      {bars ? (
        <>
          {/* 이번 달은 아직 다 안 나왔으니 막대에는 예정 금액을 세운다 */}
          <MonthBars months={u.months} values={[...u.totals.slice(0, -1), u.amount]} />
          <div className="hr" style={{ margin: "16px 0 6px" }} />
          <Span months={u.complete ? u.months : u.months.slice(0, -1)}
            values={u.complete ? u.totals : u.totals.slice(0, -1)} />
        </>
      ) : u.amount > 0 && (
        <>
          <div className="stack">
            {u.groups.map((g) => <i key={g.top.id} style={{ flex: Math.max(g.amount, 1), background: g.top.color }} />)}
          </div>
          <div className="legend-row">
            {u.groups.map((g) => (
              <span key={g.top.id}>
                <i style={{ background: g.top.color }} />{g.top.name} {Math.round((g.amount / u.amount) * 100)}%
              </span>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

/** 평균과 가장 많았던 달 */
function Span({ months, values, full }: { months: string[]; values: number[]; full?: boolean }) {
  const s = spanOf(months, values);
  if (!s) return null;
  const last = months[months.length - 1];
  return (
    <>
      <div className="plan-row num"><span className="k">지난 {s.count}달 평균</span><span className="v">{won(s.avg)}원</span></div>
      <div className="plan-row num">
        <span className="k">가장 많았던 달</span>
        <span className="v">{s.hi.month === last ? "이번 달이에요" : `${monthLabel(s.hi.month)} ${won(s.hi.v)}원`}</span>
      </div>
      {full && s.count > 2 && (
        <div className="plan-row num">
          <span className="k">가장 적었던 달</span>
          <span className="v">{s.lo.month === last ? "이번 달이에요" : `${monthLabel(s.lo.month)} ${won(s.lo.v)}원`}</span>
        </div>
      )}
    </>
  );
}

/** 묶음 하나 (공과금·통신·구독). 머리를 누르면 접힌다 */
function Group({ g, onAdd }: { g: UtilGroup; onAdd: (topId: string) => void }) {
  const [open, setOpen] = useState(true);
  const varies = g.rows.every((r) => r.varies) ? true : g.rows.every((r) => !r.varies) ? false : null;

  return (
    <section className="card">
      <button type="button" className={`ag-head group fold-head${open ? " open" : ""}`}
        aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <IconTile name={g.top.icon} color={g.top.color} />
        <span style={{ minWidth: 0 }}>
          <span className="t" style={{ display: "block" }}>{g.top.name}</span>
          <span className="s" style={{ display: "block" }}>
            {g.rows.length}개{varies === null ? "" : varies ? " · 달마다 달라요" : " · 늘 같아요"}
          </span>
        </span>
        <span className="amt num">{won(g.amount)}원</span>
        <Icon name="chevron-right" className="fchev" />
      </button>

      {open && (
        <>
          {g.rows.map((r) => (
            <Link key={r.rule.id} href={item(r.rule.id)} className="ag-item">
              <IconTile name={r.icon} color={r.color} small />
              <span className="main">
                <span className="t">{r.name}</span>
                <span className="s num">{r.varies && r.prev ? `지난달 ${won(r.prev)}원` : `매월 ${r.rule.day_of_month}일`}</span>
              </span>
              <span className="right">
                <span className="v num" style={r.recorded ? undefined : { color: "var(--ink3)" }}>{won(r.amount)}원</span>
                <Delta row={r} />
              </span>
              <Icon name="chevron-right" className="chev" />
            </Link>
          ))}
          <button type="button" className="ag-add" onClick={() => onAdd(g.top.id)}>
            <Icon name="plus" />{g.top.name} 항목 넣기
          </button>
        </>
      )}
    </section>
  );
}

/** 정기지출 화면에 들어가는 관리비 섹션 */
export function UtilitySection({ u, onAdd }: { u: Utility; onAdd: (topId: string | null) => void }) {
  if (!u.groups.length) return null;
  return (
    <>
      <div className="sec-head">
        <h2>관리비</h2>
        <Link href="/settings/recurring/utility" className="link num">묶어서 보기<Icon name="chevron-right" /></Link>
      </div>
      <Summary u={u} />
      {u.groups.map((g) => <Group key={g.top.id} g={g} onAdd={onAdd} />)}
    </>
  );
}

/** 관리비만 따로 보는 화면 */
export function UtilityScreen() {
  const { utility: u, ready } = useUtility();

  if (!ready) {
    return <main className="page"><BackBar title="관리비" href="/settings/recurring" /><Skeleton h={300} /><Skeleton h={200} /></main>;
  }
  if (!u.groups.length) {
    return (
      <main className="page">
        <BackBar title="관리비" href="/settings/recurring" />
        <section className="card">
          <p className="empty" style={{ lineHeight: 1.7 }}>
            아직 관리비로 적어 둔 것이 없어요.<br />정기지출에서 공과금·통신·구독을 넣어 보세요.
          </p>
        </section>
      </main>
    );
  }

  const varies = u.groups.flatMap((g) => g.rows).filter((r) => r.varies);
  const fixed = u.groups.flatMap((g) => g.rows).filter((r) => !r.varies);

  return (
    <main className="page wide">
      <BackBar title="관리비" href="/settings/recurring" />
      <div className="cols lean">
        <div className="col">
          <Summary u={u} bars />
          <div className="table3">
            {u.groups.map((g) => (
              <div key={g.top.id}><span>{g.top.name}</span><b className="num">{won(g.amount)}</b></div>
            ))}
          </div>
        </div>

        <div className="col">
          {varies.length > 0 && (
            <>
              <div className="sec-head"><h2>달마다 다른 것</h2><span className="cap-s">확인 후 기록</span></div>
              <section className="set">
                {varies.map((r) => {
                  const s = spanOf(u.months, r.months);
                  return (
                    <Link key={r.rule.id} href={item(r.rule.id)} className="row">
                      <IconTile name={r.icon} color={r.color} small />
                      <span className="main">
                        <span className="t">{r.name}</span>
                        <span className="s num">{s ? `${s.count}달 평균 ${won(s.avg)}원` : `매월 ${r.rule.day_of_month}일`}</span>
                      </span>
                      <span className="amt num" style={r.recorded ? undefined : { color: "var(--ink3)" }}>
                        {won(r.amount)}원
                        <small className={r.recorded && r.prev && r.now > r.prev ? "danger" : undefined}>
                          {!r.recorded ? "아직 안 나왔어요"
                            : !r.prev ? "처음 적은 달이에요"
                              : r.now === r.prev ? "지난달과 같아요"
                                : `${won(Math.abs(r.now - r.prev))}원 ${r.now > r.prev ? "많아요" : "적어요"}`}
                        </small>
                      </span>
                      <Icon name="chevron-right" className="chev" />
                    </Link>
                  );
                })}
              </section>
            </>
          )}

          {fixed.length > 0 && (
            <>
              <div className="sec-head">
                <h2>늘 같은 것</h2>
                <span className="cap-s num">한 해 {won(fixed.reduce((s, r) => s + r.amount, 0) * 12)}원</span>
              </div>
              {fixed.map((r) => priceChange(r)).some(Boolean) && (
                <section className="card" style={{ background: "var(--warn-soft)", boxShadow: "none" }}>
                  {fixed.map((r) => {
                    const c = priceChange(r);
                    if (!c) return null;
                    return (
                      <p key={r.rule.id} className="num" style={{ fontSize: 14, lineHeight: 1.65 }}>
                        <b>{r.name}</b>가 {monthLabel(u.months[c.atIndex])}부터 {won(c.from)}원 → {won(c.to)}원.
                        {" "}한 해로 {won(Math.abs(c.diff) * 12)}원 {c.diff > 0 ? "더 나가요" : "덜 나가요"}.
                      </p>
                    );
                  })}
                </section>
              )}
              <section className="set">
                {fixed.map((r) => (
                  <Link key={r.rule.id} href={item(r.rule.id)} className="row">
                    <IconTile name={r.icon} color={r.color} small />
                    <span className="main">
                      <span className="t">{r.name}</span>
                      <span className="s num">매월 {r.rule.day_of_month}일 · 한 해 {won(r.amount * 12)}원</span>
                    </span>
                    <span className="amt num">{won(r.amount)}원</span>
                    <Icon name="chevron-right" className="chev" />
                  </Link>
                ))}
              </section>
            </>
          )}
        </div>
      </div>
    </main>
  );
}

/** 관리비 항목 하나: 달마다 얼마였는지와 설정 */
export function UtilityItem({ id }: { id: string }) {
  const { utility: u, ready } = useUtility();
  const { data: cats } = useCategories();
  const { data: acc } = useAccounts();
  const [editing, setEditing] = useState(false);
  const open = useOpenTx();

  if (!ready || !cats || !acc) {
    return <main className="page"><BackBar title="관리비" href="/settings/recurring" /><Skeleton h={320} /></main>;
  }

  const found = u.groups.flatMap((g) => g.rows.map((r) => ({ r, g }))).find((x) => x.r.rule.id === id);
  if (!found) {
    return (
      <main className="page">
        <BackBar title="관리비" href="/settings/recurring" />
        <section className="card"><p className="empty">없는 항목이에요</p></section>
      </main>
    );
  }

  const { r, g } = found;
  const paid = acc.accounts.find((a) => a.id === r.rule.account_id);
  const change = priceChange(r);
  const seen = r.months.map((v, i) => ({ month: u.months[i], v })).filter((x) => x.v > 0).reverse();

  return (
    <main className="page wide">
      <BackBar title={r.name} href="/settings/recurring" right={
        <button type="button" className="icon-btn" aria-label="고치기" onClick={() => setEditing(true)}><Icon name="pencil" /></button>
      } />

      <div className="cols lean">
        <div className="col">
          <section className="card">
            <div className="ag-head" style={{ marginBottom: 14 }}>
              <IconTile name={r.icon} color={r.color} small />
              <span style={{ minWidth: 0 }}>
                <span className="t" style={{ display: "block", fontSize: 15 }}>{g.top.name}</span>
                <span className="s" style={{ display: "block" }}>
                  매월 {r.rule.day_of_month}일 · {r.varies ? "확인 후" : "바로 기록"}{r.rule.active ? "" : " · 멈춤"}
                </span>
              </span>
            </div>

            <p className="cap">{r.recorded ? "이번 달에 낸 돈" : "이번 달 예정"}</p>
            <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
              <p className="big num" style={r.recorded ? undefined : { color: "var(--ink3)" }}>{won(r.amount)}원</p>
              <span style={{ marginTop: 10 }}><Delta row={r} /></span>
            </div>
            {r.recorded && !!r.prev && r.now !== r.prev && (
              <p className="cap-s num" style={{ marginTop: 4 }}>
                지난달 {won(r.prev)}원보다 {won(Math.abs(r.now - r.prev))}원 {r.now > r.prev ? "많아요" : "적어요"}
              </p>
            )}
            {r.guessed && (
              <p className="cap-s num" style={{ marginTop: 4 }}>
                아직 안 나왔어요. 지난달 낸 만큼으로 잡아 뒀어요
              </p>
            )}

            <MonthBars months={u.months} values={[...r.months.slice(0, -1), r.amount]} />
            <div className="hr" style={{ margin: "16px 0 6px" }} />
            <Span months={r.recorded ? u.months : u.months.slice(0, -1)}
              values={r.recorded ? r.months : r.months.slice(0, -1)} full />
            <div className="hr" style={{ margin: "6px 0 0" }} />

            <div className="kv" style={{ borderTop: 0 }}><span className="k">결제수단</span><span className="v">{paid?.name ?? "안 골랐어요"}</span></div>
            <div className="kv"><span className="k">카테고리</span><span className="v">{r.cat && r.cat.id !== g.top.id ? `${g.top.name} · ${r.cat.name}` : g.top.name}</span></div>
            {!r.varies && <div className="kv"><span className="k">한 해로</span><span className="v num">{won(r.amount * 12)}원</span></div>}

            <div style={{ display: "flex", gap: 8, marginTop: 16 }}>
              <button type="button" className="btn l soft" style={{ flex: 1 }} onClick={() => setEditing(true)}>
                <Icon name="pencil" />고치기
              </button>
              <button type="button" className="btn l primary" style={{ flex: 1 }}
                onClick={() => open({ draft: {
                  kind: "expense", amount: r.recorded ? 0 : r.planned,
                  categoryId: r.rule.category_id, accountId: r.rule.account_id, memo: r.rule.memo,
                } })}>
                <Icon name="plus" />금액 넣기
              </button>
            </div>
          </section>

          {change && (
            <section className="card" style={{ background: "var(--warn-soft)", boxShadow: "none" }}>
              <p className="num" style={{ fontSize: 14.5, lineHeight: 1.65 }}>
                {monthLabel(u.months[change.atIndex])}부터 {won(change.from)}원 → {won(change.to)}원으로 바뀌었어요.
                {" "}한 해로 {won(Math.abs(change.diff) * 12)}원 {change.diff > 0 ? "더 나가요" : "덜 나가요"}.
              </p>
            </section>
          )}
        </div>

        <div className="col">
          <div className="sec-head"><h2>낸 기록</h2><span className="cap num">{seen.length}건</span></div>
          <section className="set">
            {seen.length ? seen.map((x) => (
              <div key={x.month} className="row">
                <span className="main"><span className="t num">{monthLabel(x.month)}</span></span>
                <span className="amt num danger">-{won(x.v)}원</span>
              </div>
            )) : <p className="empty">아직 이 항목으로 적어 둔 기록이 없어요</p>}
          </section>
        </div>
      </div>

      <Sheet open={editing} onClose={() => setEditing(false)} label="관리비">
        {editing && <RuleForm key={r.rule.id} rule={r.rule} cats={cats} acc={acc} utility onDone={() => setEditing(false)} />}
      </Sheet>
    </main>
  );
}
