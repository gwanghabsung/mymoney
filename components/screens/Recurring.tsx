"use client";

import { useState } from "react";
import { byId, useAccounts, useCategories, useRecurring, useUtility } from "@/lib/data";
import { won } from "@/lib/format";
import { KIND_LABEL, nextDue, untilLabel, type RecurringRule } from "@/lib/recurring";
import { Icon, IconTile } from "../Icon";
import { RuleForm } from "../RuleForm";
import { Sheet, Skeleton } from "../ui";
import { BackBar } from "./Settings";
import { UtilitySection } from "./Utility";

type Editing = { rule: RecurringRule | null; utility: boolean; top: string | null };

export function Recurring() {
  const { data: rules } = useRecurring();
  const { data: cats } = useCategories();
  const { data: acc } = useAccounts();
  const { utility } = useUtility();
  const [editing, setEditing] = useState<Editing | null>(null);

  if (!rules || !cats || !acc) {
    return <main className="page"><BackBar title="정기지출" href="/settings" /><Skeleton h={140} /><Skeleton h={240} /></main>;
  }

  const today = new Date();
  const live = rules.filter((r) => r.active);
  // 관리비 섹션에 들어간 것은 아래 목록에서 뺀다
  const inUtility = new Set(utility.groups.flatMap((g) => g.rows.map((r) => r.rule.id)));
  const rest = rules.filter((r) => !inUtility.has(r.id))
    .sort((a, b) => Number(!a.active) - Number(!b.active) || a.day_of_month - b.day_of_month);
  // 관리비는 적어 둔 금액 대신 실제로 나간 돈에서 잡으므로, 합계도 그 값으로 센다
  const monthly = utility.amount
    + live.filter((r) => r.kind === "expense" && !inUtility.has(r.id)).reduce((s, r) => s + r.amount, 0);
  const utilAmount = new Map(utility.groups.flatMap((g) => g.rows).map((r) => [r.rule.id, r.amount]));
  const soonest = live.length
    ? live.map((r) => ({ r, due: nextDue(r.day_of_month, today), amount: utilAmount.get(r.id) ?? r.amount }))
      .sort((a, b) => a.due.getTime() - b.due.getTime())[0]
    : null;

  const catById = byId(cats);
  const catOf = (id: string | null) => (id ? catById.get(id) : undefined);

  return (
    <main className="page">
      <BackBar title="정기지출" href="/settings" />

      <section className="card">
        <p className="cap">매달 나가는 돈</p>
        <p className="big num">{won(monthly)}원</p>
        {soonest && (
          <p className="cap-s num" style={{ marginTop: 4 }}>
            다음은 {soonest.due.getMonth() + 1}월 {soonest.due.getDate()}일 {soonest.r.memo || catOf(soonest.r.category_id)?.name || "정기지출"} {won(soonest.amount)}원이에요
          </p>
        )}
      </section>

      <UtilitySection u={utility} onAdd={(top) => setEditing({ rule: null, utility: true, top })} />

      {rest.length > 0 && (
        <>
          {utility.groups.length > 0 && <div className="sec-head"><h2>그 외 정기지출</h2></div>}
          <section className="set">
            {rest.map((r) => {
              const c = catOf(r.category_id);
              const top = c?.parent_id ? catOf(c.parent_id) : c;
              const due = nextDue(r.day_of_month, today);
              const sub = [
                `매월 ${r.day_of_month}일`,
                r.mode === "auto" ? "바로 기록" : "확인 후",
                r.active ? untilLabel(due, today) : "멈춤",
              ].join(" · ");
              return (
                <button key={r.id} type="button" className="row" style={r.active ? undefined : { opacity: .5 }}
                  onClick={() => setEditing({ rule: r, utility: false, top: null })}>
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
        </>
      )}

      <button type="button" className="btn primary" style={{ marginTop: 16 }}
        onClick={() => setEditing({ rule: null, utility: false, top: null })}>
        <Icon name="plus" />정기지출 추가하기
      </button>
      <p className="cap-s center" style={{ marginTop: 10, lineHeight: 1.6 }}>
        &apos;바로 기록&apos;은 그날 알아서 적혀요. &apos;확인 후&apos;는 자동기록에서 맞는지 보고 넣어요.<br />
        31일처럼 없는 날은 그달 말일에 기록해요.
      </p>

      <Sheet open={!!editing} onClose={() => setEditing(null)} label="정기지출">
        {editing && (
          <RuleForm key={editing.rule?.id ?? `new-${editing.top ?? ""}`} rule={editing.rule}
            cats={cats} acc={acc} utility={editing.utility} presetTop={editing.top}
            onDone={() => setEditing(null)} />
        )}
      </Sheet>
    </main>
  );
}
