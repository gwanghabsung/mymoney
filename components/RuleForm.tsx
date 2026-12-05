"use client";

import { useState } from "react";
import { deleteRecurring, saveRecurring, spendableAccounts, type AccountsData } from "@/lib/data";
import { onlyDigits, won } from "@/lib/format";
import { lastDue, ymd, type RecurringRule } from "@/lib/recurring";
import type { Category, Kind } from "@/lib/types";
import { Icon } from "./Icon";
import { Seg, Switch, useBusy, useToast } from "./ui";

/**
 * 정기지출 하나를 만들거나 고친다.
 * utility 를 켜면 관리비 묶음(공과금·통신·구독)만 고르게 하고 말도 쉬운 쪽으로 바꾼다.
 */
export function RuleForm({ rule, cats, acc, onDone, utility = false, presetTop = null }: {
  rule: RecurringRule | null;
  cats: Category[];
  acc: AccountsData;
  onDone: () => void;
  utility?: boolean;
  presetTop?: string | null;
}) {
  const [kind, setKind] = useState<Kind>(rule?.kind ?? "expense");
  const [amount, setAmount] = useState(rule?.amount ?? 0);
  const [day, setDay] = useState(rule?.day_of_month ?? 1);
  const [mode, setMode] = useState<"auto" | "confirm">(rule?.mode ?? (utility ? "confirm" : "auto"));
  const [memo, setMemo] = useState(rule?.memo ?? "");
  const [active, setActive] = useState(rule?.active ?? true);
  const [catId, setCatId] = useState<string | null>(rule?.category_id ?? presetTop);
  const [accId, setAccId] = useState<string | null>(rule?.account_id ?? null);
  const [toId, setToId] = useState<string | null>(rule?.to_account_id ?? null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const { run, busy } = useBusy();
  const toast = useToast();

  const catKind = kind === "income" ? "income" : "expense";
  const all = cats.filter((c) => c.kind === catKind && !c.parent_id && (!c.hidden || c.id === catId));
  const tops = utility ? all.filter((c) => c.is_utility) : all;
  const picked = cats.find((c) => c.id === catId);
  const topId = picked?.parent_id ?? picked?.id ?? null;
  // 큰 카테고리를 아직 안 골랐으면 세부도 없다 (topId 가 null 이면 큰 카테고리가 몽땅 걸린다)
  const subs = topId ? cats.filter((c) => c.parent_id === topId && (!c.hidden || c.id === catId)) : [];
  const topCat = tops.find((c) => c.id === topId);
  const usable = acc.accounts.filter((a) => (!a.hidden && !a.closed_on) || a.id === accId || a.id === toId);
  // 상품·증권 계좌에서는 돈이 나가지 않는다 (옮기기만 된다)
  const payable = kind === "expense" ? spendableAccounts(acc, usable, accId) : usable;
  const accountId = accId ?? payable.find((a) => a.active !== false)?.id ?? payable[0]?.id ?? null;
  const toAccountId = toId ?? usable.find((a) => a.id !== accountId)?.id ?? null;

  async function save() {
    if (amount <= 0) { toast("금액을 적어 주세요"); return; }
    if (kind !== "transfer" && !catId) { toast(utility ? "무엇인지 골라 주세요" : "카테고리를 골라 주세요"); return; }
    if (kind === "transfer" && (!accountId || !toAccountId || accountId === toAccountId)) { toast("보내는 곳과 받는 곳을 골라 주세요"); return; }
    const ok = await run(() => saveRecurring({
      id: rule?.id, kind, amount, day_of_month: day, mode, memo: memo.trim() || null, active,
      category_id: kind === "transfer" ? null : catId,
      account_id: accountId,
      to_account_id: kind === "transfer" ? toAccountId : null,
      // 새로 만들 때는 이미 지나간 이번 달 몫을 만들지 않는다
      ...(rule ? {} : { last_run_on: ymd(lastDue(day, new Date())) }),
    }));
    if (ok) { toast(rule ? "저장했어요" : utility ? "관리비를 만들었어요" : "정기지출을 만들었어요"); onDone(); }
  }

  async function remove() {
    if (!rule) return;
    if (!confirmDelete) { setConfirmDelete(true); return; }
    const ok = await run(() => deleteRecurring(rule.id), "지우지 못했어요");
    if (ok) { toast("지웠어요. 이미 기록된 건 그대로 있어요"); onDone(); }
  }

  const title = utility ? (rule ? "관리비 고치기" : "새 관리비") : rule ? "정기지출 고치기" : "새 정기지출";

  return (
    <div>
      <p className="mid">{title}</p>
      {!utility && (
        <Seg value={kind} onChange={(k) => { setKind(k); setCatId(null); setAccId(null); }}
          options={[["expense", "지출"], ["income", "수입"], ["transfer", "이체"]]} />
      )}

      {kind !== "transfer" && (
        <>
          <p className="lbl">{utility ? "어느 묶음인가요?" : "카테고리"}</p>
          <div className="chips wrap">
            {tops.map((c) => (
              <button key={c.id} type="button" className={`chip soft${topId === c.id ? " on" : ""}`} onClick={() => setCatId(c.id)}>{c.name}</button>
            ))}
          </div>
          {/* 세부는 고른 카테고리 안에 있는 것이니, 칩을 나란히 두지 않고 상자로 한 칸 들여 보여 준다 */}
          {topCat && subs.length > 0 && (
            <div className="sub-box" style={{ marginTop: 10 }}>
              <p className="sub-q">
                {utility ? `${topCat.name} 중에 무엇인가요?` : `${topCat.name} 안에서 더 나눌까요?`}
                {!utility && <span>안 골라도 돼요</span>}
              </p>
              <div className="sub-chips">
                {subs.map((sc) => (
                  <button key={sc.id} type="button" className={`chip${catId === sc.id ? " on" : ""}`}
                    onClick={() => setCatId(catId === sc.id ? topId : sc.id)}>{sc.name}</button>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      <label className="lbl" htmlFor="rc-amount">매달 얼마인가요?</label>
      <input id="rc-amount" className="input num" inputMode="numeric" value={amount ? won(amount) : ""} placeholder="0"
        onChange={(e) => setAmount(Math.min(onlyDigits(e.target.value), 9_999_999_999))} autoFocus={!rule} />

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

      <p className="lbl">{utility ? "금액이 달마다 다른가요?" : "어떻게 기록할까요?"}</p>
      <Seg value={mode} onChange={setMode}
        options={utility ? [["confirm", "달마다 달라요"], ["auto", "늘 같아요"]] : [["auto", "바로 기록"], ["confirm", "확인 후"]]} />
      <p className="cap-s" style={{ marginTop: 8, lineHeight: 1.55 }}>
        {mode === "auto"
          ? "금액이 늘 같은 월세·구독에 좋아요. 그날 알아서 적혀요."
          : `${utility ? "" : "관리비처럼 금액이 달마다 다를 때. "}${day}일에 자동기록으로 올라와요. 고지서를 보고 금액을 고쳐 넣어요.`}
      </p>

      <label className="lbl" htmlFor="rc-memo">이름 <span style={{ color: "var(--ink3)" }}>(메모로 남아요)</span></label>
      <input id="rc-memo" className="input" value={memo} maxLength={40} onChange={(e) => setMemo(e.target.value)}
        placeholder={utility ? "예: 넷플릭스" : "예: 월세"} />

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
