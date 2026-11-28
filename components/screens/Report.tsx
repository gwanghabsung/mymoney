"use client";

import Link from "next/link";
import { useState } from "react";
import { applyBudget, makeReport, useCategories, useReport } from "@/lib/data";
import { addMonths, monthKey, won } from "@/lib/format";
import type { Grade, Report as Row } from "@/lib/types";
import { Icon, IconTile } from "../Icon";
import { Bar, Skeleton, useBusy, useToast } from "../ui";
import { BackBar } from "./Settings";

const REWRITE_MAX = 3;

const GRADE: Record<Grade, { tone: string; icon: string; color: string }> = {
  "잘했어요": { tone: "inc", icon: "circle-check", color: "#087a54" },
  "아쉬워요": { tone: "warn", icon: "target", color: "#a86500" },
  "정신 차려요": { tone: "danger", icon: "zap", color: "#c8323a" },
};

const monthName = (m: string) => `${Number(m.slice(5))}월`;

/** AI 가 쓴 지난달 리포트. 숫자는 모두 서버가 계산해 넣은 것만 보여 준다 */
export function Report({ month }: { month: string }) {
  const { data: report, isLoading } = useReport(month);
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  // 서버가 알려 주는 이유(키가 없어요, 기록이 없어요)를 그대로 보여 준다
  async function write(rewrite: boolean) {
    if (busy) return;
    setBusy(true);
    try {
      await makeReport(month, rewrite);
      toast(rewrite ? "다시 썼어요" : "리포트가 나왔어요");
    } catch (e) {
      toast((e as Error).message || "리포트를 쓰지 못했어요");
    } finally {
      setBusy(false);
    }
  }

  if (isLoading || report === undefined) {
    return <main className="page"><BackBar title={`${monthName(month)} 리포트`} href="/stats" /><Skeleton h={220} /><Skeleton h={260} /></main>;
  }

  if (!report) {
    return (
      <main className="page">
        <BackBar title={`${monthName(month)} 리포트`} href="/stats" />
        <section className="card">
          <p className="mid" style={{ lineHeight: 1.4 }}>{monthName(month)} 리포트가<br />아직 없어요</p>
          <p className="cap" style={{ marginTop: 10, lineHeight: 1.6 }}>
            그달 기록을 모아 AI가 읽고, 잘한 것과 새는 곳을 짚어 줘요.
            매달 1일 아침에 저절로 나오고, 지금 바로 만들 수도 있어요.
          </p>
          <button type="button" className="btn primary" style={{ marginTop: 18 }} onClick={() => write(false)} disabled={busy}>
            {busy ? "쓰는 중이에요" : "리포트 만들기"}
          </button>
          <p className="cap-s center" style={{ marginTop: 10 }}>20초쯤 걸려요</p>
        </section>
      </main>
    );
  }

  return <Body report={report} onRewrite={() => write(true)} busy={busy} />;
}

function Body({ report, onRewrite, busy }: { report: Row; onRewrite: () => void; busy: boolean }) {
  const o = report.output;
  const i = report.input;
  const g = GRADE[report.grade] ?? GRADE["아쉬워요"];
  const month = report.month;

  return (
    <main className="page wide">
      <BackBar title={`${monthName(month)} 리포트`} href="/stats" />

      <div className="cols lean">
        <div className="col">
          <section className="card grade-card">
            <span className={`pill ${g.tone}`} style={{ color: g.color }}>
              <Icon name={g.icon} />{report.grade}
            </span>
            <p className="big" style={{ marginTop: 12, lineHeight: 1.35 }}>{o.headline}</p>
            <p className="cap" style={{ marginTop: 10, lineHeight: 1.65 }}>{o.summary}</p>
          </section>

          <div className="tiles num">
            <div className="tile">
              <span>{monthName(month)}에 쓴 돈</span>
              <b>{won(i.expense_total)}원</b>
              <small>
                지난달보다 {i.last_month.diff === 0 ? "그대로" : `${won(Math.abs(i.last_month.diff))}원 ${i.last_month.diff > 0 ? "더" : "덜"}`}
              </small>
            </div>
            <div className="tile">
              <span>모은 돈</span>
              <b className={i.saved >= 0 ? "inc" : "danger"}>{won(i.saved)}원</b>
              <small>{i.income_total > 0 ? `수입의 ${i.saving_rate_pct}%` : "수입 기록이 없어요"}</small>
            </div>
          </div>

          {i.budget.total > 0 && (
            <section className="card">
              <div className="budget-line">
                <span className="cap num">예산 {won(i.budget.total)}원 중</span>
                <span className="num" style={{ fontWeight: 700 }}>{i.budget.used_pct}%</span>
              </div>
              <div style={{ marginTop: 10 }}>
                <Bar pct={Math.min(100, i.budget.used_pct)} lv={i.budget.used_pct >= 100 ? "danger" : i.budget.used_pct >= 90 ? "warn" : undefined} />
              </div>
              <p className="cap-s num" style={{ marginTop: 8 }}>
                {i.budget.left >= 0 ? `${won(i.budget.left)}원 남겼어요` : `${won(-i.budget.left)}원 넘겼어요`}
                {i.missing_record_days > 0 && ` · 기록 빠진 날 ${i.missing_record_days}일`}
              </p>
            </section>
          )}

          {o.praise.length > 0 && (
            <>
              <div className="sec-head"><h2>잘한 것</h2></div>
              {o.praise.map((p) => (
                <section key={p.title} className="card rep-card">
                  <div className="rep-head">
                    <IconTile name="circle-check" color="#087a54" small />
                    <span className="t">{p.title}</span>
                  </div>
                  <p className="rep-body">{p.detail}</p>
                </section>
              ))}
            </>
          )}

          {o.scold.length > 0 && (
            <>
              <div className="sec-head"><h2>혼날 것</h2><span className="cap">듣기 싫어도 들어야 해요</span></div>
              {o.scold.map((s, n) => (
                <section key={`${s.category}-${n}`} className="card rep-card scold">
                  <div className="rep-head">
                    <IconTile name="zap" color="#c8323a" small />
                    <span className="t">{s.category}</span>
                  </div>
                  <p className="fact">{s.fact}</p>
                  <p className="rep-body">{s.why}</p>
                  <p className="rule"><Icon name="chevron-right" />{s.rule}</p>
                </section>
              ))}
            </>
          )}
        </div>

        <div className="col">
          {(o.promise_check?.length ?? 0) > 0 && (
            <>
              <div className="sec-head"><h2>지난달 약속</h2></div>
              <section className="card tight">
                {o.promise_check!.map((p, n) => {
                  const kept = p.result === "지켰어요";
                  return (
                    <div key={`${p.promise}-${n}`} className="row">
                      <IconTile name={kept ? "circle-check" : "x"} color={kept ? "#087a54" : "#c8323a"} small />
                      <span className="main">
                        <span className="t" style={{ whiteSpace: "normal" }}>{p.promise}</span>
                        <span className="s" style={{ whiteSpace: "normal" }}>{p.comment}</span>
                      </span>
                      <span className={`pill ${kept ? "inc" : "danger"}`}>{p.result}</span>
                    </div>
                  );
                })}
              </section>
            </>
          )}

          {o.next_actions.length > 0 && (
            <>
              <div className="sec-head"><h2>{monthName(addMonths(month, 1))}에 할 일</h2><span className="cap">다음 리포트에서 채점해요</span></div>
              <section className="card tight">
                {o.next_actions.map((a, n) => (
                  <div key={`${a.text}-${n}`} className="row">
                    <span className="pill mute num" style={{ width: 26, justifyContent: "center", flex: "none" }}>{n + 1}</span>
                    <span className="main">
                      <span className="t" style={{ whiteSpace: "normal" }}>{a.text}</span>
                      <span className="s">
                        {a.category ? `${a.category} · ` : ""}{a.kind}
                        {a.limit == null ? "" : ` ${a.kind === "금액 한도" ? `${won(a.limit)}원` : `${a.limit}${a.kind === "횟수 한도" ? "번" : "일"}`}`}
                      </span>
                    </span>
                  </div>
                ))}
              </section>
            </>
          )}

          {(o.budget_suggestions?.length ?? 0) > 0 && (
            <>
              <div className="sec-head"><h2>예산 제안</h2><span className="cap">{monthName(addMonths(month, 1))} 예산</span></div>
              {o.budget_suggestions!.map((b) => <Suggestion key={b.category} month={month} s={b} />)}
            </>
          )}

          <section className="card" style={{ background: "var(--brand-soft)", boxShadow: "none" }}>
            <p style={{ fontSize: 16, lineHeight: 1.65, fontWeight: 600 }}>{o.closing}</p>
          </section>

          <div className="narrow-center">
            <button type="button" className="btn l soft" onClick={onRewrite} disabled={busy || report.rewrite_count >= REWRITE_MAX}>
              {busy ? "쓰는 중이에요" : report.rewrite_count >= REWRITE_MAX ? "다시 쓰기를 다 썼어요" : "다시 쓰기"}
            </button>
            <p className="cap-s center" style={{ marginTop: 10, lineHeight: 1.6 }}>
              다시 쓰기 {report.rewrite_count}/{REWRITE_MAX}번 썼어요 · {report.model}<br />
              숫자는 가계부 기록에서 그대로 가져왔어요. AI는 말만 써요.
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}

/** 예산 제안 한 줄. [적용하기] 를 누르면 다음 달 예산에 바로 넣는다 */
function Suggestion({ month, s }: { month: string; s: { category: string; current: number; suggested: number; reason: string } }) {
  const { data: cats } = useCategories();
  const [done, setDone] = useState(false);
  const { run, busy } = useBusy();
  const toast = useToast();
  const target = addMonths(month, 1);
  const c = cats?.find((x) => x.name === s.category && !x.parent_id) ?? cats?.find((x) => x.name === s.category);

  async function apply() {
    if (!c) { toast("그 카테고리를 찾지 못했어요"); return; }
    const ok = await run(() => applyBudget(target, c.parent_id ?? c.id, Math.round(s.suggested)));
    if (ok) { setDone(true); toast(`${monthName(target)} ${s.category} 예산을 ${won(s.suggested)}원으로 맞췄어요`); }
  }

  return (
    <section className="card" style={{ padding: "16px 20px" }}>
      <div className="ag-head">
        <IconTile name={c?.icon ?? "target"} color={c?.color ?? "#3b5b8c"} small />
        <span style={{ minWidth: 0, flex: 1 }}>
          <span className="t" style={{ display: "block" }}>{s.category}</span>
          <span className="s num" style={{ display: "block" }}>
            {s.current > 0 ? `${won(s.current)}원 → ` : "예산 없음 → "}
            <b style={{ color: "var(--ink)", fontWeight: 700 }}>{won(s.suggested)}원</b>
          </span>
        </span>
      </div>
      <p className="cap" style={{ marginTop: 10, lineHeight: 1.6 }}>{s.reason}</p>
      <button type="button" className="btn m tint" style={{ marginTop: 12 }} onClick={apply} disabled={busy || done}>
        {done ? "넣었어요" : `${monthName(target)} 예산에 적용하기`}
      </button>
    </section>
  );
}

/** 통계 월간 맨 위에 다는 배너 */
export function ReportBanner({ month }: { month: string }) {
  const { data: report } = useReport(month);
  const over = month < monthKey(new Date());
  if (!report && !over) return null;
  const g = report ? GRADE[report.grade] ?? GRADE["아쉬워요"] : null;

  return (
    <Link href={`/report/${month}`} className="notice">
      <IconTile name={g ? g.icon : "sparkles"} color={g ? g.color : "#3b5b8c"} small />
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: "block", fontSize: 15, fontWeight: 600 }}>
          {report ? report.output.headline : `${monthName(month)} 리포트 만들기`}
        </span>
        <span style={{ display: "block", fontSize: 13, color: "var(--ink2)", marginTop: 2 }}>
          {report ? `AI 리포트 · ${report.grade}` : "그달 기록을 AI가 읽고 짚어 줘요"}
        </span>
      </span>
      <Icon name="chevron-right" className="chev" />
    </Link>
  );
}
