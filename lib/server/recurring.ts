import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * 정기지출을 실제 기록으로 만든다. 날짜는 모두 한국 달력 기준.
 * - mode "auto"  : 바로 기록으로 들어간다
 * - mode "confirm": 자동기록(확인 대기)으로 들어간다
 * last_run_on 으로 같은 달을 두 번 만들지 않는다. 오래 안 열었으면 밀린 달도 채운다(최대 12번).
 */

type Rule = {
  id: string; user_id?: string; kind: "expense" | "income" | "transfer"; amount: number;
  category_id: string | null; account_id: string | null; to_account_id: string | null;
  day_of_month: number; mode: "auto" | "confirm"; memo: string | null; last_run_on: string | null;
};

const KST = 9 * 60 * 60 * 1000;
const pad = (n: number) => String(n).padStart(2, "0");

/** 지금 한국 날짜 */
function kstToday() {
  const k = new Date(Date.now() + KST);
  return { y: k.getUTCFullYear(), m: k.getUTCMonth(), d: k.getUTCDate() };
}

/** 그 달에 없는 날(2월 31일)은 말일로 */
function dueOf(y: number, m: number, day: number) {
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return { y, m, d: Math.min(day, last) };
}
const key = (x: { y: number; m: number; d: number }) => `${x.y}-${pad(x.m + 1)}-${pad(x.d)}`;
/** 그날 한국 시간 아침 9시 */
const atNine = (x: { y: number; m: number; d: number }) => new Date(Date.UTC(x.y, x.m, x.d, 0, 0, 0)).toISOString();

/** last_run_on 다음부터 오늘까지 밀린 예정일 */
function missed(rule: Pick<Rule, "day_of_month" | "last_run_on">) {
  const today = kstToday();
  const todayKey = key(today);
  let cur = dueOf(today.y, today.m, rule.day_of_month);
  if (key(cur) > todayKey) cur = dueOf(today.y, today.m - 1, rule.day_of_month);

  const out: { y: number; m: number; d: number }[] = [];
  for (let i = 0; i < 12; i++) {
    const k = key(cur);
    if (rule.last_run_on && k <= rule.last_run_on) break;
    out.unshift(cur);
    cur = dueOf(cur.y, cur.m - 1, rule.day_of_month);
  }
  return out;
}

export async function runRecurring(db: SupabaseClient, userId: string) {
  const { data: rules, error } = await db.from("recurring_rules").select("*").eq("user_id", userId).eq("active", true);
  if (error) throw new Error(error.message);

  let made = 0, pending = 0;
  for (const raw of (rules ?? []) as Rule[]) {
    const rule = { ...raw, amount: Number(raw.amount) };
    const dues = missed(rule);
    if (!dues.length) continue;

    for (const due of dues) {
      const row = {
        user_id: userId,
        kind: rule.kind,
        amount: rule.amount,
        occurred_at: atNine(due),
        category_id: rule.kind === "transfer" ? null : rule.category_id,
        account_id: rule.account_id,
        to_account_id: rule.kind === "transfer" ? rule.to_account_id : null,
        memo: rule.memo,
      };
      if (rule.mode === "auto") {
        const { error: e } = await db.from("transactions").insert({ ...row, source: "recurring" });
        if (e) throw new Error(e.message);
        made++;
      } else {
        const { error: e } = await db.from("inbox_items").insert({
          user_id: userId, source: "recurring", raw_text: null, status: "pending",
          parsed: { ...row, rule_id: rule.id },
        });
        if (e) throw new Error(e.message);
        pending++;
      }
    }
    const { error: e } = await db.from("recurring_rules").update({ last_run_on: key(dues[dues.length - 1]) }).eq("id", rule.id);
    if (e) throw new Error(e.message);
  }
  return { made, pending };
}
