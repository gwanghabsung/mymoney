"use client";

import { useState } from "react";
import { saveBudgets, useBudgets, useCategories } from "@/lib/data";
import { addMonths, monthKey, monthLabel, onlyDigits, won } from "@/lib/format";
import { sb } from "@/lib/supabase";
import { IconTile } from "../Icon";
import { MonthNav } from "../MonthNav";
import { Skeleton, useBusy, useToast } from "../ui";
import { BackBar } from "./Settings";

export function BudgetEdit() {
  const thisMonth = monthKey(new Date());
  const [month, setMonth] = useState(thisMonth);
  const next = addMonths(thisMonth, 1);
  return (
    <main className="page">
      <BackBar title="예산" />
      <div className="topbar" style={{ marginTop: -8 }}>
        <MonthNav month={month} onChange={setMonth} max={next} />
      </div>
      {month === next && (
        <p className="cap-s center" style={{ marginBottom: 12, lineHeight: 1.6 }}>
          다음 달 예산을 미리 정해 두는 거예요. 1일이 되면 이 예산으로 시작해요.
        </p>
      )}
      <BudgetForm key={month} month={month} />
    </main>
  );
}

function BudgetForm({ month }: { month: string }) {
  const { data: budgets } = useBudgets(month);
  const { data: cats } = useCategories();
  const [draft, setDraft] = useState<Record<string, number> | null>(null);
  const { run, busy } = useBusy();
  const toast = useToast();
  if (!budgets || !cats) return <Skeleton h={400} />;

  const tops = cats.filter((c) => c.kind === "expense" && !c.parent_id && !c.hidden);
  const saved = Object.fromEntries(budgets.filter((b) => b.category_id).map((b) => [b.category_id!, b.amount]));
  const values = draft ?? saved;
  const total = tops.reduce((a, c) => a + (values[c.id] ?? 0), 0);

  async function copyPrev() {
    const prev = addMonths(month, -1);
    const { data, error } = await sb().from("budgets").select("category_id, amount").eq("month", prev);
    if (error || !data?.length) { toast(`${monthLabel(prev)} 예산이 없어요`); return; }
    setDraft(Object.fromEntries(data.filter((b) => b.category_id).map((b) => [b.category_id as string, Number(b.amount)])));
    toast(`${monthLabel(prev)} 예산을 불러왔어요. 저장해야 반영돼요`);
  }

  async function save() {
    const ok = await run(() => saveBudgets(month, tops.map((c) => ({ category_id: c.id, amount: values[c.id] ?? 0 }))));
    if (ok) { setDraft(null); toast(`${monthLabel(month)} 예산을 저장했어요`); }
  }

  return (
    <>
      <section className="card">
        <p className="cap">{monthLabel(month)} 예산 합계</p>
        <p className="big num">{won(total)}원</p>
        <button type="button" className="btn m tint" style={{ marginTop: 12 }} onClick={copyPrev}>
          {monthLabel(addMonths(month, -1))} 예산 불러오기
        </button>
      </section>
      <section className="set">
        {tops.map((c) => (
          <label key={c.id} className="row">
            <IconTile name={c.icon} color={c.color} small />
            <span className="main"><span className="t">{c.name}</span>{c.is_fixed && <span className="s">고정비</span>}</span>
            <input
              className="num" inputMode="numeric" placeholder="0" aria-label={`${c.name} 예산`}
              style={{ width: 120, border: 0, background: "none", textAlign: "right", fontSize: 16, fontWeight: 600, outline: "none" }}
              value={values[c.id] ? won(values[c.id]) : ""}
              onChange={(e) => setDraft({ ...values, [c.id]: Math.min(onlyDigits(e.target.value), 999_999_999) })}
            />
            <span style={{ fontWeight: 600 }}>원</span>
          </label>
        ))}
      </section>
      <p className="cap-s" style={{ margin: "12px 4px 0", lineHeight: 1.6 }}>비워 두면 그 카테고리는 예산 없이 기록만 해요. 홈의 전체 예산은 위 합계예요.</p>
      <button type="button" className="btn primary" style={{ marginTop: 16 }} onClick={save} disabled={busy || !draft}>
        {monthLabel(month)} 예산 저장하기
      </button>
    </>
  );
}
