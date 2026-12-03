"use client";

import { useState } from "react";
import {
  monthlySavingOf, netWorthOf, saveSettings, topOf, useAccounts, useBudgets, useCategories, useHoldings,
  useRecurring, useSettings,
} from "@/lib/data";
import { josa, monthKey, monthLabel, onlyDigits, parseMonth, readKorean, won } from "@/lib/format";
import { USD_KRW_DEFAULT } from "@/lib/stock";
import { Icon, IconTile } from "../Icon";
import { Bar, Sheet, Skeleton, useBusy, useToast } from "../ui";
import { BackBar } from "./Settings";

/** 며칠째 쓰고 있는지. 첫날이 1일째 */
const daysSince = (iso: string) => {
  const start = new Date(`${iso}T00:00:00`);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.max(1, Math.round((today.getTime() - start.getTime()) / 86400000) + 1);
};

/** 나와 내 목표. 닉네임·나이·목표 금액·평균 급여를 두고, 저축 비율을 본다 */
export function MyPage() {
  const month = monthKey(new Date());
  const { data: s } = useSettings();
  const { data: acc } = useAccounts();
  const { data: holdings } = useHoldings();
  const { data: budgets } = useBudgets(month);
  const { data: cats } = useCategories();
  const { data: rules } = useRecurring();
  const [editing, setEditing] = useState(false);

  if (!s || !acc) {
    return <main className="page"><BackBar title="마이페이지" href="/settings" /><Skeleton h={160} /><Skeleton h={220} /></main>;
  }

  const name = s.nickname?.trim() || "";
  const year = new Date().getFullYear();
  const age = s.birth_year ? year - s.birth_year + 1 : null;
  const days = daysSince(s.joined_on);

  const net = netWorthOf(acc, holdings, Number(s.usd_krw ?? USD_KRW_DEFAULT));
  const goal = Number(s.goal_amount ?? 0);
  const left = Math.max(0, goal - net);
  const goalPct = goal > 0 ? Math.min(100, (net / goal) * 100) : 0;

  // 기한을 정했으면 거기까지 매달 얼마씩 모아야 하는지 낸다
  const due = s.goal_date ? parseMonth(s.goal_date.slice(0, 7)) : null;
  const now = new Date();
  const monthsLeft = due ? (due.y - now.getFullYear()) * 12 + (due.m - 1 - now.getMonth()) : null;
  const needMonthly = monthsLeft !== null && monthsLeft > 0 ? left / monthsLeft : null;

  const income = Number(s.monthly_income ?? 0);
  const saving = monthlySavingOf(acc);
  const budget = (budgets ?? []).reduce((t, b) => t + b.amount, 0);

  // 정기지출은 이미 예산에 잡힌 카테고리면 예산 안에 있다. 밖에 있는 것만 따로 센다
  const budgeted = new Set((budgets ?? []).filter((b) => b.amount > 0 && b.category_id).map((b) => b.category_id!));
  const live = (rules ?? []).filter((r) => r.active && r.kind === "expense");
  const fixedAll = live.reduce((t, r) => t + r.amount, 0);
  const fixed = live
    .filter((r) => { const top = topOf(cats, r.category_id); return !top || !budgeted.has(top); })
    .reduce((t, r) => t + r.amount, 0);

  const rest = Math.max(0, income - budget - fixed - saving);
  const pct = (v: number) => (income > 0 ? (v / income) * 100 : 0);
  const over = income > 0 && budget + fixed + saving > income;

  return (
    <main className="page wide">
      <BackBar title="마이페이지" href="/settings" right={
        <button type="button" className="icon-btn" aria-label="내 정보 고치기" onClick={() => setEditing(true)}><Icon name="pencil" /></button>
      } />

      <section className="card me-hero">
        <IconTile name="user" color="#1e3a64" />
        <div style={{ minWidth: 0 }}>
          <p className="me-name">{name || "이름을 정해 주세요"}</p>
          <p className="cap-s num" style={{ marginTop: 4 }}>
            {age ? `${age}살 · ` : ""}가계부와 <b style={{ color: "var(--ink)" }}>{days}일째</b>
          </p>
        </div>
        {!name && <button type="button" className="btn m tint" onClick={() => setEditing(true)}>정하기</button>}
      </section>

      <div className="cols">
        <div className="col">
          <section className="card">
            <p className="cap">모으고 싶은 돈</p>
            {goal > 0 ? (
              <>
                <p className="big num">{won(left)}원<span style={{ fontSize: 17, color: "var(--ink2)", fontWeight: 600 }}> 남았어요</span></p>
                <p className="cap-s num" style={{ marginTop: 8 }}>
                  {s.goal_label?.trim() ? `${s.goal_label.trim()} · ` : ""}목표 {readKorean(goal)} 가운데 {Math.floor(goalPct)}%를 모았어요
                </p>
                <div style={{ marginTop: 14 }}><Bar pct={goalPct} lv={goalPct >= 100 ? "" : "gold"} /></div>
                <div className="hr" style={{ margin: "16px 0 6px" }} />
                <div className="plan-row num"><span className="k">지금 순자산</span><span className="v">{won(net)}원</span></div>
                <div className="plan-row num"><span className="k">목표</span><span className="v">{won(goal)}원</span></div>
                {due && (
                  <div className="plan-row num"><span className="k">목표 날짜</span>
                    <span className="v">
                      {due.y}년 {due.m}월
                      {monthsLeft !== null && (
                        <span className="faint" style={{ marginLeft: 6 }}>
                          {monthsLeft > 0 ? `${monthsLeft}개월 남음` : monthsLeft === 0 ? "이번 달" : "지났어요"}
                        </span>
                      )}
                    </span>
                  </div>
                )}
                {left > 0 && needMonthly !== null && (
                  <div className="plan-row num"><span className="k">매달 모아야 하는 돈</span>
                    <span className="v"><b>{won(needMonthly)}원</b></span>
                  </div>
                )}
                {saving > 0 && left > 0 && (
                  <div className="plan-row num"><span className="k">지금 저축 속도라면</span>
                    <span className="v">{Math.ceil(left / saving)}개월 뒤</span>
                  </div>
                )}
                {left > 0 && needMonthly !== null && saving > 0 && (
                  <p className={`cap-s num${saving >= needMonthly ? " inc" : " danger"}`} style={{ marginTop: 10, lineHeight: 1.6 }}>
                    {saving >= needMonthly
                      ? `지금 속도면 ${Math.max(0, monthsLeft! - Math.ceil(left / saving))}개월 일찍 닿아요`
                      : `기한을 맞추려면 매달 ${won(needMonthly - saving)}원을 더 모아야 해요`}
                  </p>
                )}
                {left > 0 && monthsLeft !== null && monthsLeft <= 0 && (
                  <p className="cap-s danger" style={{ marginTop: 10, lineHeight: 1.6 }}>
                    목표 날짜가 지났어요. 날짜를 다시 정하거나 목표를 손봐 주세요.
                  </p>
                )}
              </>
            ) : (
              <>
                <p className="big num">{won(net)}원</p>
                <p className="cap-s" style={{ marginTop: 8, lineHeight: 1.6 }}>
                  지금 순자산이에요. 목표 금액을 정하면 얼마나 남았는지 내 드려요.
                </p>
                <button type="button" className="btn m tint" style={{ marginTop: 12 }} onClick={() => setEditing(true)}>목표 정하기</button>
              </>
            )}
          </section>
        </div>

        <div className="col">
          <section className="card">
            <p className="cap">{monthLabel(month)}에 저축으로 가는 돈</p>
            {income > 0 ? (
              <>
                <p className="big num">{pct(saving).toFixed(0)}%</p>
                <p className="cap-s num" style={{ marginTop: 8 }}>
                  한 달 {won(income)}원 가운데 {won(saving)}원
                </p>

                <div className="split" style={{ marginTop: 16 }} role="img"
                  aria-label={`예산 ${pct(budget).toFixed(0)}%, 정기지출 ${pct(fixed).toFixed(0)}%, 저축 ${pct(saving).toFixed(0)}%, 남는 돈 ${pct(rest).toFixed(0)}%`}>
                  <i className="b" style={{ width: `${Math.min(100, pct(budget))}%` }} />
                  <i className="f" style={{ width: `${Math.min(100, pct(fixed))}%` }} />
                  <i className="s" style={{ width: `${Math.min(100, pct(saving))}%` }} />
                  <i className="r" style={{ width: `${Math.max(0, pct(rest))}%` }} />
                </div>
                <div className="split-key num">
                  <span><i className="b" />예산 {won(budget)}원</span>
                  {fixed > 0 && <span><i className="f" />정기지출 {won(fixed)}원</span>}
                  <span><i className="s" />저축 {won(saving)}원</span>
                  <span><i className="r" />남는 돈 {won(rest)}원</span>
                </div>

                {over && (
                  <p className="cap-s" style={{ marginTop: 12, color: "var(--danger)", lineHeight: 1.6 }}>
                    예산·정기지출·저축을 더하면 한 달 수입보다 {won(budget + fixed + saving - income)}원 많아요.
                  </p>
                )}
                <p className="cap-s" style={{ marginTop: 12, lineHeight: 1.6 }}>
                  저축은 굴리는 <b style={{ color: "var(--ink)" }}>적금</b>의 매달 넣는 돈을 모은 값이에요.
                  예산은 {monthLabel(month)}에 정해 둔 예산 합계고요.
                  {fixedAll > 0 && (fixedAll > fixed
                    ? <> 정기지출 {won(fixedAll)}원 가운데 예산에 이미 잡힌 {won(fixedAll - fixed)}원은 예산 쪽에 들어 있어요.</>
                    : <> 정기지출은 예산에 안 잡힌 것들이에요.</>)}
                </p>
              </>
            ) : (
              <>
                <p className="big num">{saving > 0 ? `${won(saving)}원` : "아직 없어요"}</p>
                <p className="cap-s" style={{ marginTop: 8, lineHeight: 1.6 }}>
                  {saving > 0 ? "매달 적금으로 나가는 돈이에요. " : "적금을 만들면 매달 나가는 돈을 세 드려요. "}
                  한 달 수입을 적으면 그 가운데 몇 %인지 보여 드려요.
                </p>
                <button type="button" className="btn m tint" style={{ marginTop: 12 }} onClick={() => setEditing(true)}>수입 적기</button>
              </>
            )}
          </section>
        </div>
      </div>

      <Sheet open={editing} onClose={() => setEditing(false)} label="내 정보">
        {editing && <ProfileForm s={s} net={net} onDone={() => setEditing(false)} />}
      </Sheet>
    </main>
  );
}

function ProfileForm({ s, net, onDone }: {
  s: NonNullable<ReturnType<typeof useSettings>["data"]>; net: number; onDone: () => void;
}) {
  const year = new Date().getFullYear();
  const [name, setName] = useState(s.nickname ?? "");
  const [age, setAge] = useState(s.birth_year ? String(year - s.birth_year + 1) : "");
  const [income, setIncome] = useState(Number(s.monthly_income ?? 0));
  const [goal, setGoal] = useState(Number(s.goal_amount ?? 0));
  const [label, setLabel] = useState(s.goal_label ?? "");
  const [due, setDue] = useState(s.goal_date ? s.goal_date.slice(0, 7) : "");
  const { run, busy } = useBusy();
  const toast = useToast();

  // 기한을 정하면 매달 얼마씩인지 바로 보여 준다
  const now = new Date();
  const left = Math.max(0, goal - net);
  const months = due ? (parseMonth(due).y - now.getFullYear()) * 12 + (parseMonth(due).m - 1 - now.getMonth()) : 0;
  const dueHint = !due
    ? "정하면 그때까지 매달 얼마씩 모아야 하는지 내 드려요."
    : months <= 0
      ? "이번 달이거나 지난 달이에요. 앞으로 날짜를 골라 주세요."
      : left > 0
        ? `${months}개월 남았어요. 남은 ${won(left)}원을 채우려면 매달 ${won(left / months)}원씩이에요.`
        : "목표를 이미 채웠어요.";

  async function save() {
    const n = Number(age);
    if (age && (!Number.isInteger(n) || n < 1 || n > 120)) { toast("나이를 다시 적어 주세요"); return; }
    const ok = await run(() => saveSettings({
      nickname: name.trim() || null,
      birth_year: age ? year - n + 1 : null,
      monthly_income: income,
      goal_amount: goal,
      goal_label: label.trim() || null,
      goal_date: due ? `${due}-01` : null,
    }));
    if (ok) { toast(name.trim() ? `${josa(name.trim(), "을", "를")} 저장했어요` : "저장했어요"); onDone(); }
  }

  return (
    <div>
      <p className="mid">내 정보</p>

      <div className="kv-2">
        <div>
          <label className="lbl" htmlFor="me-name">닉네임</label>
          <input id="me-name" className="input" value={name} maxLength={12} placeholder="예: 자취왕" autoFocus
            onChange={(e) => setName(e.target.value)} />
        </div>
        <div>
          <label className="lbl" htmlFor="me-age">나이</label>
          <input id="me-age" className="input num" inputMode="numeric" value={age} maxLength={3} placeholder="29"
            onChange={(e) => setAge(e.target.value.replace(/[^\d]/g, "").slice(0, 3))} />
        </div>
      </div>
      <p className="cap-s" style={{ marginTop: 8 }}>나이는 태어난 해로 저장해서 해가 바뀌면 저절로 한 살 올라가요.</p>

      <label className="lbl" htmlFor="me-income">한 달에 손에 들어오는 돈 <span style={{ color: "var(--ink3)" }}>(원)</span></label>
      <input id="me-income" className="input num" inputMode="numeric" value={income ? won(income) : ""} placeholder="2,800,000"
        onChange={(e) => setIncome(Math.min(onlyDigits(e.target.value), 999_999_999))} />
      <p className="cap-s" style={{ marginTop: 8, lineHeight: 1.55 }}>
        세금을 뗀 실수령액으로 적어 주세요. 예산과 적금이 그 가운데 몇 %인지 내는 데만 써요.
      </p>

      <label className="lbl" htmlFor="me-goal">모으고 싶은 돈 <span style={{ color: "var(--ink3)" }}>(원)</span></label>
      <input id="me-goal" className="input num" inputMode="numeric" value={goal ? won(goal) : ""} placeholder="100,000,000"
        onChange={(e) => setGoal(Math.min(onlyDigits(e.target.value), 999_999_999_999))} />
      <p className="cap-s num" style={{ marginTop: 8 }}>{goal > 0 ? `${readKorean(goal)}을 모으는 게 목표예요` : "순자산이 이만큼 되면 목표를 채운 거예요"}</p>

      <label className="lbl" htmlFor="me-due">언제까지 <span style={{ color: "var(--ink3)" }}>(안 정해도 돼요)</span></label>
      <input id="me-due" className="input" type="month" value={due} min={monthKey(new Date())}
        onChange={(e) => setDue(e.target.value)} />
      <p className="cap-s" style={{ marginTop: 8, lineHeight: 1.55 }}>
        {dueHint}
      </p>

      <label className="lbl" htmlFor="me-label">목표 이름 <span style={{ color: "var(--ink3)" }}>(안 적어도 돼요)</span></label>
      <input id="me-label" className="input" value={label} maxLength={20} placeholder="예: 전세 보증금"
        onChange={(e) => setLabel(e.target.value)} />

      <button type="button" className="btn primary" style={{ marginTop: 18 }} onClick={save} disabled={busy}>저장하기</button>
    </div>
  );
}
