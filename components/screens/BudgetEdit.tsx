"use client";

import { useState } from "react";
import { saveBudgets, topOf, useBudgets, useCategories, useRecurring } from "@/lib/data";
import { addMonths, josa, monthKey, monthLabel, onlyDigits, won } from "@/lib/format";
import { sb } from "@/lib/supabase";
import { Icon, IconTile } from "../Icon";
import { MonthNav } from "../MonthNav";
import { Skeleton, useBusy, useToast } from "../ui";
import Link from "next/link";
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
  const { data: rules } = useRecurring();
  const [draft, setDraft] = useState<Record<string, number> | null>(null);
  const { run, busy } = useBusy();
  const toast = useToast();
  if (!budgets || !cats) return <Skeleton h={400} />;

  const tops = cats.filter((c) => c.kind === "expense" && !c.parent_id && !c.hidden);
  const saved = Object.fromEntries(budgets.filter((b) => b.category_id).map((b) => [b.category_id!, b.amount]));
  const values = draft ?? saved;
  const total = tops.reduce((a, c) => a + (values[c.id] ?? 0), 0);

  // 정기지출은 이 달에 꼭 나갈 돈이라 카테고리마다 "적어도 이만큼"이 된다
  const fixedBy = new Map<string, number>();
  for (const r of rules ?? []) {
    if (!r.active || r.kind !== "expense") continue;
    const top = topOf(cats, r.category_id);
    if (top) fixedBy.set(top, (fixedBy.get(top) ?? 0) + r.amount);
  }
  const fixedSum = [...fixedBy.values()].reduce((a, b) => a + b, 0);
  const short = tops.filter((c) => (fixedBy.get(c.id) ?? 0) > (values[c.id] ?? 0));

  async function copyPrev() {
    const prev = addMonths(month, -1);
    const { data, error } = await sb().from("budgets").select("category_id, amount").eq("month", prev);
    if (error || !data?.length) { toast(`${monthLabel(prev)} 예산이 없어요`); return; }
    setDraft(Object.fromEntries(data.filter((b) => b.category_id).map((b) => [b.category_id as string, Number(b.amount)])));
    toast(`${monthLabel(prev)} 예산을 불러왔어요. 저장해야 반영돼요`);
  }

  /** 정기지출만큼은 적어도 잡아 둔다 */
  function fillFixed() {
    const next = { ...values };
    for (const c of tops) next[c.id] = Math.max(next[c.id] ?? 0, fixedBy.get(c.id) ?? 0);
    setDraft(next);
    toast("정기지출만큼 채웠어요. 저장해야 반영돼요");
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
      {fixedSum > 0 && (
        <section className="card">
          <div className="row" style={{ padding: 0 }}>
            <IconTile name="repeat" color="#7a5fb0" small />
            <span className="main">
              <span className="t">정기지출로 매달 나가는 돈</span>
              <span className="s">{[...fixedBy.keys()].length}개 카테고리에 걸려 있어요</span>
            </span>
            <span className="amt num">{won(fixedSum)}원</span>
          </div>
          {short.length > 0 ? (
            <>
              <p className="cap-s" style={{ marginTop: 12, lineHeight: 1.6 }}>
                <b style={{ color: "var(--ink)" }}>{short.map((c) => c.name).join(" · ")}</b>
                {josa(short[short.length - 1].name, "은", "는")} 정기지출보다 예산이 적어요.
              </p>
              <button type="button" className="btn m tint" style={{ marginTop: 10 }} onClick={fillFixed}>정기지출만큼 채우기</button>
            </>
          ) : (
            <p className="cap-s" style={{ marginTop: 12, lineHeight: 1.6 }}>예산이 정기지출을 모두 덮고 있어요.</p>
          )}
          <Link href="/settings/recurring" className="link-btn">정기지출 고치기<Icon name="chevron-right" /></Link>
        </section>
      )}

      <section className="set">
        {tops.map((c) => (
          <label key={c.id} className="row">
            <IconTile name={c.icon} color={c.color} small />
            <span className="main">
              <span className="t">{c.name}</span>
              <span className="s num">
                {[c.is_fixed && "고정비", (fixedBy.get(c.id) ?? 0) > 0 && `정기지출 ${won(fixedBy.get(c.id)!)}원`].filter(Boolean).join(" · ")}
              </span>
            </span>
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
