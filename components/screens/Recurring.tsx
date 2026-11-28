"use client";

import { useState } from "react";
import { deleteRecurring, saveRecurring, spendableAccounts, useAccounts, useCategories, useRecurring } from "@/lib/data";
import { onlyDigits, won } from "@/lib/format";
import { KIND_LABEL, lastDue, nextDue, untilLabel, ymd, type RecurringRule } from "@/lib/recurring";
import type { Kind } from "@/lib/types";
import { Icon, IconTile } from "../Icon";
import { Seg, Sheet, Skeleton, Switch, useBusy, useToast } from "../ui";
import { BackBar } from "./Settings";

export function Recurring() {
  const { data: rules } = useRecurring();
  const { data: cats } = useCategories();
  const { data: acc } = useAccounts();
  const [editing, setEditing] = useState<RecurringRule | "new" | null>(null);

  if (!rules || !cats || !acc) {
    return <main className="page"><BackBar title="정기지출" href="/settings" /><Skeleton h={140} /><Skeleton h={240} /></main>;
  }

  const today = new Date();
  const live = rules.filter((r) => r.active);
  const monthly = live.filter((r) => r.kind === "expense").reduce((s, r) => s + r.amount, 0);
  const sorted = [...rules].sort((a, b) => Number(!a.active) - Number(!b.active) || a.day_of_month - b.day_of_month);
  const soonest = live.length
    ? live.map((r) => ({ r, due: nextDue(r.day_of_month, today) })).sort((a, b) => a.due.getTime() - b.due.getTime())[0]
    : null;

  const catOf = (id: string | null) => cats.find((c) => c.id === id);

  return (
    <main className="page">
      <BackBar title="정기지출" href="/settings" />

      <section className="card">
        <p className="cap">매달 나가는 돈</p>
        <p className="big num">{won(monthly)}원</p>
        {soonest && (
          <p className="cap-s num" style={{ marginTop: 4 }}>
            다음은 {soonest.due.getMonth() + 1}월 {soonest.due.getDate()}일 {soonest.r.memo || catOf(soonest.r.category_id)?.name || "정기지출"} {won(soonest.r.amount)}원이에요
          </p>
        )}
      </section>

      {sorted.length > 0 && (
        <section className="set">
          {sorted.map((r) => {
            const c = catOf(r.category_id);
            const top = c?.parent_id ? catOf(c.parent_id) : c;
            const due = nextDue(r.day_of_month, today);
            const sub = [
              `매월 ${r.day_of_month}일`,
              r.mode === "auto" ? "바로 기록" : "확인 후",
              r.active ? untilLabel(due, today) : "멈춤",
            ].join(" · ");
            return (
              <button key={r.id} type="button" className="row" style={r.active ? undefined : { opacity: .5 }} onClick={() => setEditing(r)}>
                <IconTile name={r.kind === "transfer" ? "arrow-left-right" : top?.icon ?? "repeat"} color={r.kind === "transfer" ? "#5f6e84" : top?.color ?? "#7a5fb0"} small />
                <span className="main">
                  <span className="t">{r.memo || c?.name || KIND_LABEL[r.kind]}</span>
                  <span className="s num">{sub}</span>
                </span>
                <span className={`amt num${r.kind === "income" ? " inc" : ""}`} style={r.kind === "transfer" ? { color: "var(--ink3)" } : undefined}>
                  {r.kind === "expense" ? "-" : r.kind === "income" ? "+" : ""}{won(r.amount)}원
                </span>
                <Icon name="chevron-right" className="chev" />
              </button>
            );
          })}
        </section>
      )}

      <button type="button" className="btn primary" style={{ marginTop: 16 }} onClick={() => setEditing("new")}>
        <Icon name="plus" />정기지출 추가하기
      </button>
      <p className="cap-s center" style={{ marginTop: 10, lineHeight: 1.6 }}>
        &apos;바로 기록&apos;은 그날 알아서 적혀요. &apos;확인 후&apos;는 자동기록에서 맞는지 보고 넣어요.<br />
        31일처럼 없는 날은 그달 말일에 기록해요.
      </p>

      <Sheet open={!!editing} onClose={() => setEditing(null)} label="정기지출">
        {editing && (
          <RuleForm key={editing === "new" ? "new" : editing.id} rule={editing === "new" ? null : editing}
            cats={cats} acc={acc} onDone={() => setEditing(null)} />
        )}
      </Sheet>
    </main>
  );
}

function RuleForm({ rule, cats, acc, onDone }: {
  rule: RecurringRule | null;
  cats: NonNullable<ReturnType<typeof useCategories>["data"]>;
  acc: NonNullable<ReturnType<typeof useAccounts>["data"]>;
  onDone: () => void;
}) {
  const [kind, setKind] = useState<Kind>(rule?.kind ?? "expense");
  const [amount, setAmount] = useState(rule?.amount ?? 0);
  const [day, setDay] = useState(rule?.day_of_month ?? 1);
  const [mode, setMode] = useState<"auto" | "confirm">(rule?.mode ?? "auto");
  const [memo, setMemo] = useState(rule?.memo ?? "");
  const [active, setActive] = useState(rule?.active ?? true);
  const [catId, setCatId] = useState<string | null>(rule?.category_id ?? null);
  const [accId, setAccId] = useState<string | null>(rule?.account_id ?? null);
  const [toId, setToId] = useState<string | null>(rule?.to_account_id ?? null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const { run, busy } = useBusy();
  const toast = useToast();

  const catKind = kind === "income" ? "income" : "expense";
  const tops = cats.filter((c) => c.kind === catKind && !c.parent_id && (!c.hidden || c.id === catId));
  const picked = cats.find((c) => c.id === catId);
  const topId = picked?.parent_id ?? picked?.id ?? null;
  // 큰 카테고리를 아직 안 골랐으면 세부도 없다 (topId 가 null 이면 큰 카테고리가 몽땅 걸린다)
  const subs = topId ? cats.filter((c) => c.parent_id === topId && (!c.hidden || c.id === catId)) : [];
  const usable = acc.accounts.filter((a) => (!a.hidden && !a.closed_on) || a.id === accId || a.id === toId);
  // 상품·증권 계좌에서는 돈이 나가지 않는다 (옮기기만 된다)
  const payable = kind === "expense" ? spendableAccounts(acc, usable, accId) : usable;
  const accountId = accId ?? payable.find((a) => a.active !== false)?.id ?? payable[0]?.id ?? null;
  const toAccountId = toId ?? usable.find((a) => a.id !== accountId)?.id ?? null;

  async function save() {
    if (amount <= 0) { toast("금액을 적어 주세요"); return; }
    if (kind !== "transfer" && !catId) { toast("카테고리를 골라 주세요"); return; }
    if (kind === "transfer" && (!accountId || !toAccountId || accountId === toAccountId)) { toast("보내는 곳과 받는 곳을 골라 주세요"); return; }
    const ok = await run(() => saveRecurring({
      id: rule?.id, kind, amount, day_of_month: day, mode, memo: memo.trim() || null, active,
      category_id: kind === "transfer" ? null : catId,
      account_id: accountId,
      to_account_id: kind === "transfer" ? toAccountId : null,
      // 새로 만들 때는 이미 지나간 이번 달 몫을 만들지 않는다
      ...(rule ? {} : { last_run_on: ymd(lastDue(day, new Date())) }),
    }));
    if (ok) { toast(rule ? "저장했어요" : "정기지출을 만들었어요"); onDone(); }
  }

  async function remove() {
    if (!rule) return;
    if (!confirmDelete) { setConfirmDelete(true); return; }
    const ok = await run(() => deleteRecurring(rule.id), "지우지 못했어요");
    if (ok) { toast("지웠어요. 이미 기록된 건 그대로 있어요"); onDone(); }
  }

  return (
    <div>
      <p className="mid">{rule ? "정기지출 고치기" : "새 정기지출"}</p>
      <Seg value={kind} onChange={(k) => { setKind(k); setCatId(null); setAccId(null); }}
        options={[["expense", "지출"], ["income", "수입"], ["transfer", "이체"]]} />

      <label className="lbl" htmlFor="rc-amount">매달 얼마인가요?</label>
      <input id="rc-amount" className="input num" inputMode="numeric" value={amount ? won(amount) : ""} placeholder="0"
        onChange={(e) => setAmount(Math.min(onlyDigits(e.target.value), 9_999_999_999))} autoFocus={!rule} />

      {kind !== "transfer" && (
        <>
          <p className="lbl">카테고리</p>
          <div className="chips wrap">
            {tops.map((c) => (
              <button key={c.id} type="button" className={`chip soft${topId === c.id ? " on" : ""}`} onClick={() => setCatId(c.id)}>{c.name}</button>
            ))}
          </div>
          {subs.length > 0 && (
            <div className="chips wrap" style={{ marginTop: 8 }}>
              {subs.map((sc) => (
                <button key={sc.id} type="button" className={`chip soft${catId === sc.id ? " on" : ""}`}
                  onClick={() => setCatId(catId === sc.id ? topId : sc.id)}>{sc.name}</button>
              ))}
            </div>
          )}
        </>
      )}

      <div className="kv">
        <label className="k" htmlFor="rc-acc">{kind === "transfer" ? "보내는 곳" : kind === "income" ? "들어온 곳" : "결제수단"}</label>
        <span className="v">
          <select id="rc-acc" value={accountId ?? ""} onChange={(e) => setAccId(e.target.value)}>
            {payable.map((a) => <option key={a.id} value={a.id}>{a.name}{a.active === false ? " (안 씀)" : ""}</option>)}
          </select>
          <Icon name="chevron-down" />
        </span>
      </div>
      {kind === "transfer" && (
        <div className="kv">
          <label className="k" htmlFor="rc-to">받는 곳</label>
          <span className="v">
            <select id="rc-to" value={toAccountId ?? ""} onChange={(e) => setToId(e.target.value)}>
              {usable.map((a) => <option key={a.id} value={a.id}>{a.name}{a.active === false ? " (안 씀)" : ""}</option>)}
            </select>
            <Icon name="chevron-down" />
          </span>
        </div>
      )}
      <div className="kv">
        <label className="k" htmlFor="rc-day">언제</label>
        <span className="v">
          매월
          <select id="rc-day" value={day} onChange={(e) => setDay(Number(e.target.value))}>
            {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => <option key={d} value={d}>{d}일</option>)}
          </select>
          <Icon name="chevron-down" />
        </span>
      </div>

      <p className="lbl">어떻게 기록할까요?</p>
      <Seg value={mode} onChange={setMode} options={[["auto", "바로 기록"], ["confirm", "확인 후"]]} />
      <p className="cap-s" style={{ marginTop: 8, lineHeight: 1.55 }}>
        {mode === "auto" ? "금액이 늘 같은 월세·구독에 좋아요. 그날 알아서 적혀요." : "관리비처럼 금액이 달마다 다를 때. 자동기록에서 보고 넣어요."}
      </p>

      <label className="lbl" htmlFor="rc-memo">이름 <span style={{ color: "var(--ink3)" }}>(메모로 남아요)</span></label>
      <input id="rc-memo" className="input" value={memo} maxLength={40} onChange={(e) => setMemo(e.target.value)} placeholder="예: 월세" />

      {rule && (
        <div className="row" style={{ paddingTop: 16 }}>
          <span className="main"><span className="t" style={{ fontSize: 15 }}>지금 쓰고 있어요</span><span className="s">끄면 다음 달부터 기록하지 않아요</span></span>
          <Switch on={active} onChange={setActive} label="정기지출 켜기" />
        </div>
      )}

      {rule ? (
        <div className="duo-btn" style={{ marginTop: 16 }}>
          <button type="button" className="btn danger" onClick={remove} disabled={busy}>
            <Icon name="trash-2" />{confirmDelete ? "정말 지울게요" : "지우기"}
          </button>
          <button type="button" className="btn primary" onClick={save} disabled={busy}>저장하기</button>
        </div>
      ) : (
        <button type="button" className="btn primary" style={{ marginTop: 16 }} onClick={save} disabled={busy}>
          매월 {day}일로 만들기
        </button>
      )}
    </div>
  );
}
