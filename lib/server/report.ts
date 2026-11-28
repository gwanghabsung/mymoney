// 서버에서만 쓴다. 월간 리포트에 넣을 숫자를 모두 코드가 계산한다.
// AI 는 계산하지 않는다. 여기서 만든 숫자로 말만 쓴다.
import type { SupabaseClient } from "@supabase/supabase-js";
import { USD_KRW_DEFAULT, holdingStat } from "../stock";
import type { Flag, Grade, Holding, ReportInput } from "../types";

const KST = 9 * 60 * 60 * 1000;

const parse = (month: string) => {
  const [y, m] = month.split("-").map(Number);
  return { y, m };
};
export function addMonths(month: string, delta: number) {
  const { y, m } = parse(month);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}
/** 그 달 1일 0시(한국)를 UTC ISO 로 */
const startIso = (month: string) => {
  const { y, m } = parse(month);
  return new Date(Date.UTC(y, m - 1, 1) - KST).toISOString();
};
const daysIn = (month: string) => {
  const { y, m } = parse(month);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
};
const kst = (iso: string) => new Date(new Date(iso).getTime() + KST);
const kstMonth = (iso: string) => {
  const d = kst(iso);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
};
const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

export type Tx = { kind: string; amount: number; occurred_at: string; category_id: string | null; memo: string | null };
export type Cat = { id: string; parent_id: string | null; name: string; is_fixed: boolean };
export type Promised = { id: string; text: string; category_id: string | null; kind: string; limit: number | null };
export type Raw = {
  txs: Tx[];
  cats: Cat[];
  budgets: { category_id: string | null; amount: number }[];
  promises: Promised[];
};

/** 줄이기 쉬운 세부 카테고리. 반복되면 짚는다 */
const EASY_SUBS = ["배달음식", "간식", "음료", "카페", "술", "택시", "편의점"];
const VAGUE = ["기타", "미분류"];

/**
 * 받아 온 기록으로 입력 JSON 을 만든다. DB 를 건드리지 않는 순수 계산이라 그대로 시험할 수 있다.
 * nowIso 는 "오늘"(이번 달이면 기록 빠진 날을 오늘까지만 센다).
 */
export function computeInput(raw: Raw, month: string, nowIso = new Date().toISOString()) {
  const { txs, cats, budgets, promises } = raw;
  const byId = new Map(cats.map((c) => [c.id, c]));
  const topOf = (id: string | null) => {
    const c = id ? byId.get(id) : undefined;
    return c ? (c.parent_id ?? c.id) : null;
  };
  const inMonth = (t: Tx, m: string) => kstMonth(t.occurred_at) === m;
  const spend = txs.filter((t) => t.kind === "expense");
  const mine = spend.filter((t) => inMonth(t, month));

  const incomeTotal = txs.filter((t) => t.kind === "income" && inMonth(t, month)).reduce((s, t) => s + Number(t.amount), 0);
  const expenseTotal = mine.reduce((s, t) => s + Number(t.amount), 0);
  const lastTotal = spend.filter((t) => inMonth(t, addMonths(month, -1))).reduce((s, t) => s + Number(t.amount), 0);

  // 예산: 전체 예산 줄이 있으면 그것, 없으면 카테고리 예산의 합
  const catBudget = new Map(budgets.filter((b) => b.category_id).map((b) => [b.category_id as string, Number(b.amount)]));
  const totalBudget = Number(budgets.find((b) => !b.category_id)?.amount ?? 0) || [...catBudget.values()].reduce((s, v) => s + v, 0);

  // 큰 카테고리별로 모은다
  const sumBy = (m: string) => {
    const out = new Map<string, { spent: number; count: number }>();
    for (const t of spend) {
      if (!inMonth(t, m)) continue;
      const top = topOf(t.category_id);
      if (!top) continue;
      const cur = out.get(top) ?? { spent: 0, count: 0 };
      out.set(top, { spent: cur.spent + Number(t.amount), count: cur.count + 1 });
    }
    return out;
  };
  const cur = sumBy(month);
  const prev = sumBy(addMonths(month, -1));
  const back = [1, 2, 3].map((i) => sumBy(addMonths(month, -i)));

  const categories: ReportInput["categories"] = [...cur.entries()]
    .map(([id, v]) => {
      const c = byId.get(id);
      if (!c) return null;
      const rows = mine.filter((t) => topOf(t.category_id) === id);

      const subMap = new Map<string, { spent: number; count: number }>();
      for (const t of rows) {
        const sub = t.category_id ? byId.get(t.category_id) : undefined;
        if (!sub?.parent_id) continue;
        const s = subMap.get(sub.name) ?? { spent: 0, count: 0 };
        subMap.set(sub.name, { spent: s.spent + Number(t.amount), count: s.count + 1 });
      }
      const merMap = new Map<string, { spent: number; count: number }>();
      for (const t of rows) {
        const name = (t.memo ?? "").trim().slice(0, 20);
        if (name.length < 2) continue;
        const s = merMap.get(name) ?? { spent: 0, count: 0 };
        merMap.set(name, { spent: s.spent + Number(t.amount), count: s.count + 1 });
      }

      const budget = catBudget.get(id) ?? 0;
      const lastMonth = prev.get(id)?.spent ?? 0;
      const avg3 = Math.round(back.reduce((s, m) => s + (m.get(id)?.spent ?? 0), 0) / 3);
      const subs = [...subMap.entries()].map(([name, s]) => ({ name, ...s })).sort((a, b) => b.spent - a.spent);
      const merchants = [...merMap.entries()].map(([name, s]) => ({ name, ...s }))
        .filter((m) => m.count >= 2).sort((a, b) => b.spent - a.spent).slice(0, 2);

      return {
        name: c.name, is_fixed: c.is_fixed, spent: v.spent, budget, used_pct: pct(v.spent, budget),
        last_month: lastMonth, diff_vs_last: v.spent - lastMonth, avg_3m: avg3, count: v.count,
        ...(subs.length ? { subs } : {}),
        ...(merchants.length ? { top_merchants: merchants } : {}),
      };
    })
    .filter((x): x is NonNullable<typeof x> => !!x)
    .sort((a, b) => b.spent - a.spent);

  // 기록이 빠진 날 (이번 달이면 오늘까지만 센다)
  const today = kst(nowIso);
  const thisMonth = `${today.getUTCFullYear()}-${String(today.getUTCMonth() + 1).padStart(2, "0")}`;
  const lastDay = month === thisMonth ? today.getUTCDate() : daysIn(month);
  const written = new Set(txs.filter((t) => inMonth(t, month)).map((t) => kst(t.occurred_at).getUTCDate()));
  let missing = 0;
  for (let d = 1; d <= lastDay; d++) if (!written.has(d)) missing++;

  // ───────── 지난달 약속 채점 ─────────
  const previous: ReportInput["previous_promises"] = [];
  const judged: { id: string; result: "지켰어요" | "못 지켰어요" }[] = [];
  const missed: { text: string; actual: number }[] = [];
  for (const p of promises) {
    const c = p.category_id ? byId.get(p.category_id) : null;
    const rows = c ? mine.filter((t) => (c.parent_id ? t.category_id === c.id : topOf(t.category_id) === c.id)) : [];
    const limit = Number(p.limit ?? 0);
    let actual = 0;
    let kept = true;
    if (p.kind === "기록 습관") {
      actual = missing;
      kept = missing <= limit;
    } else if (!c) {
      continue; // 어느 카테고리인지 모르면 채점하지 않는다
    } else if (p.kind === "횟수 한도") {
      actual = rows.length;
      kept = actual <= limit;
    } else {
      actual = rows.reduce((s, t) => s + Number(t.amount), 0);
      kept = actual <= limit;
    }
    const result = kept ? "지켰어요" : "못 지켰어요";
    previous.push({ text: p.text, result, actual });
    judged.push({ id: p.id, result });
    if (!kept) missed.push({ text: p.text, actual });
  }

  // ───────── 혼낼 거리 찾기 ─────────
  const flags: Flag[] = [];
  for (const c of categories) {
    if (c.is_fixed) continue;
    if (c.budget > 0 && c.used_pct >= 100) flags.push({ type: "over_budget", level: "firm", category: c.name, spent: c.spent, budget: c.budget, used_pct: c.used_pct });
    else if (c.budget > 0 && c.used_pct >= 90) flags.push({ type: "near_budget", level: "warn", category: c.name, used_pct: c.used_pct });

    if (VAGUE.some((v) => c.name.includes(v)) && expenseTotal > 0 && c.spent / expenseTotal > 0.05)
      flags.push({ type: "vague_category", level: "firm", category: c.name, spent: c.spent, share_pct: Number(((c.spent / expenseTotal) * 100).toFixed(1)) });

    for (const s of c.subs ?? []) {
      if (!EASY_SUBS.includes(s.name) || s.count < 2 || s.spent < 20000) continue;
      flags.push({
        type: "sub_repeat", level: "firm", category: c.name, sub: s.name, count: s.count, spent: s.spent,
        ...(c.diff_vs_last < 0 ? { compare: { label: `지난달보다 줄인 ${c.name}`, amount: -c.diff_vs_last } } : {}),
      });
    }

    if (c.avg_3m > 0 && c.spent > c.avg_3m * 1.3 && c.spent - c.avg_3m >= 30000)
      flags.push({ type: "spike", level: "firm", category: c.name, spent: c.spent, avg_3m: c.avg_3m, up_pct: pct(c.spent - c.avg_3m, c.avg_3m) });
  }
  const lateNight = mine.filter((t) => kst(t.occurred_at).getUTCHours() >= 22);
  if (lateNight.length > 3)
    flags.push({ type: "late_night", level: "warn", count: lateNight.length, spent: lateNight.reduce((s, t) => s + Number(t.amount), 0) });
  if (missing > 3) flags.push({ type: "missing_days", level: "warn", days: missing });
  for (const m of missed) flags.push({ type: "promise_missed", level: "firm", text: m.text, actual: m.actual });

  // ───────── 등급 (코드가 정한다) ─────────
  const totalPct = pct(expenseTotal, totalBudget);
  const over = categories.some((c) => !c.is_fixed && c.budget > 0 && c.used_pct >= 100);
  const near = categories.some((c) => !c.is_fixed && c.budget > 0 && c.used_pct >= 90);
  const grade: Grade =
    (totalBudget > 0 && totalPct >= 100) || over || missed.length >= 2 ? "정신 차려요"
    : (totalBudget > 0 && totalPct >= 90) || near || flags.some((f) => f.level === "firm") ? "아쉬워요"
    : "잘했어요";

  const input: ReportInput = {
    month,
    grade,
    days_in_month: daysIn(month),
    missing_record_days: missing,
    income_total: incomeTotal,
    expense_total: expenseTotal,
    saved: incomeTotal - expenseTotal,
    saving_rate_pct: pct(incomeTotal - expenseTotal, incomeTotal),
    last_month: { expense_total: lastTotal, diff: expenseTotal - lastTotal },
    budget: { total: totalBudget, used_pct: totalPct, left: totalBudget - expenseTotal },
    categories,
    flags,
    previous_promises: previous,
  };
  return { input, judged };
}

/** 1000줄씩 나눠 모두 받는다 */
async function allRows<T>(make: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>) {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await make(from, from + 999);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []));
    if (!data || data.length < 1000) return out;
  }
}

export async function buildInput(db: SupabaseClient, userId: string, month: string): Promise<ReportInput> {
  const from = addMonths(month, -3);
  const next = addMonths(month, 1);

  const [txs, cats, budgets, promises] = await Promise.all([
    allRows<Tx>((a, b) =>
      db.from("transactions").select("kind, amount, occurred_at, category_id, memo")
        .eq("user_id", userId).gte("occurred_at", startIso(from)).lt("occurred_at", startIso(next)).range(a, b)),
    allRows<Cat>((a, b) => db.from("categories").select("id, parent_id, name, is_fixed").eq("user_id", userId).range(a, b)),
    allRows<{ category_id: string | null; amount: number }>((a, b) =>
      db.from("budgets").select("category_id, amount").eq("user_id", userId).eq("month", month).range(a, b)),
    allRows<Promised>((a, b) =>
      db.from("report_promises").select("id, text, category_id, kind, limit").eq("user_id", userId).eq("month", month).range(a, b)),
  ]);

  const { input, judged } = computeInput({ txs, cats, budgets, promises }, month);
  for (const j of judged) await db.from("report_promises").update({ result: j.result }).eq("id", j.id);

  const dividend = await dividendBlock(db, userId, month);
  return dividend ? { ...input, dividend } : input;
}

const valueOf = (h: Holding, usd: number) => holdingStat({
  ...h,
  shares: Number(h.shares), avg_price: Number(h.avg_price),
  current_price: h.current_price == null ? null : Number(h.current_price),
  dividend_manual: Number(h.dividend_manual ?? 0), realized: Number(h.realized ?? 0),
}, 0, usd).value;

/** 배당 진행 상황. 목표를 아직 안 정했으면 넣지 않는다 */
async function dividendBlock(db: SupabaseClient, userId: string, month: string) {
  const { data: goal } = await db.from("dividend_goal").select("*").eq("user_id", userId).maybeSingle();
  if (!goal) return null;
  const byHoldings = ((goal.principal_mode as string | null) ?? "holdings") === "holdings";
  const groupIds = (goal.principal_group_ids as string[] | null) ?? [];
  if (!byHoldings && groupIds.length === 0) return null;

  const usd = Number(
    (await db.from("settings").select("usd_krw").eq("user_id", userId).maybeSingle()).data?.usd_krw ?? USD_KRW_DEFAULT,
  );
  let principal = 0;
  let bought = 0;

  if (byHoldings) {
    // 원금 = 배당주로 표시한 종목의 평가금액, 이번 달 산 금액 = 이번 달 매수 기록
    const stocks = await allRows<Holding>((a, b) =>
      db.from("holdings").select("*").eq("user_id", userId).eq("hidden", false).eq("is_dividend", true).range(a, b));
    if (!stocks.length) return null;
    principal = stocks.reduce((s, h) => s + valueOf(h, usd), 0);

    const owned = new Map(stocks.map((h) => [h.id, h.currency === "USD" ? usd : 1]));
    const trades = await allRows<{ holding_id: string; kind: string; shares: number; price: number; fee: number; traded_on: string }>(
      (a, b) => db.from("trades").select("holding_id, kind, shares, price, fee, traded_on").eq("user_id", userId).eq("kind", "buy").range(a, b));
    for (const t of trades) {
      if (t.traded_on.slice(0, 7) !== month) continue;
      const rate = owned.get(t.holding_id);
      if (rate) bought += (Number(t.shares) * Number(t.price) + Number(t.fee ?? 0)) * rate;
    }
    bought = Math.round(bought);
  } else {
    const [accounts, stocks] = await Promise.all([
      allRows<{ id: string; opening_balance: number }>((a, b) =>
        db.from("accounts").select("id, opening_balance").eq("user_id", userId).eq("hidden", false).in("group_id", groupIds).range(a, b)),
      allRows<Holding>((a, b) =>
        db.from("holdings").select("*").eq("user_id", userId).eq("hidden", false).in("group_id", groupIds).range(a, b)),
    ]);
    if (!accounts.length && !stocks.length) return null;
    const ids = accounts.map((a) => a.id);

    const moves = ids.length
      ? await allRows<{ kind: string; amount: number; account_id: string | null; to_account_id: string | null; occurred_at: string }>((a, b) =>
          db.from("transactions").select("kind, amount, account_id, to_account_id, occurred_at").eq("user_id", userId)
            .or(`account_id.in.(${ids.join(",")}),to_account_id.in.(${ids.join(",")})`).range(a, b))
      : [];

    // 원금 = 고른 그룹의 계좌 잔액 + 그 그룹에 적어 둔 종목 평가금액
    principal = accounts.reduce((s, a) => s + Number(a.opening_balance), 0)
      + stocks.reduce((s, h) => s + valueOf(h, usd), 0);
    for (const t of moves) {
      const into = !!t.to_account_id && ids.includes(t.to_account_id);
      const outOf = !!t.account_id && ids.includes(t.account_id);
      const amt = Number(t.amount);
      if (t.kind === "income" && outOf) principal += amt;
      if (t.kind === "expense" && outOf) principal -= amt;
      if (t.kind === "transfer" && into) {
        principal += amt;
        if (kstMonth(t.occurred_at) === month) bought += amt;
      }
      if (t.kind === "transfer" && outOf) principal -= amt;
    }
  }

  const yieldPct = Number(goal.yield_pct ?? 0);
  const targetMonthly = Number(goal.target_monthly ?? 0);
  const expected = Math.round((principal * yieldPct) / 100 / 12);
  const need = yieldPct > 0 ? (targetMonthly * 12) / (yieldPct / 100) : 0;
  const target = goal.target_date ? new Date(`${goal.target_date}T00:00`) : null;
  const { y, m } = parse(month);
  const monthsLeft = target ? Math.max(1, (target.getFullYear() - y) * 12 + (target.getMonth() + 1 - m)) : 48;

  return {
    goal_monthly: targetMonthly,
    expected_monthly: expected,
    progress_pct: pct(expected, targetMonthly),
    buy_plan_this_month: need > principal ? Math.round((need - principal) / monthsLeft) : 0,
    bought_this_month: bought,
  };
}

/** 다음 달에 채점하려고 "다음 달 할 일"을 규칙으로 저장한다 */
export async function savePromises(
  db: SupabaseClient, userId: string, month: string,
  actions: { text: string; category?: string; kind: string; limit?: number }[],
) {
  const target = addMonths(month, 1);
  const cats = await allRows<Cat>((a, b) => db.from("categories").select("id, parent_id, name, is_fixed").eq("user_id", userId).range(a, b));
  await db.from("report_promises").delete().eq("user_id", userId).eq("month", target);
  const rows = actions.slice(0, 3).map((a) => {
    const name = (a.category ?? "").trim();
    const c = name ? cats.find((x) => x.name === name) ?? null : null;
    return {
      user_id: userId, month: target, text: a.text.slice(0, 120),
      category_id: c?.id ?? null, kind: a.kind, limit: a.limit ?? null,
    };
  });
  if (rows.length) await db.from("report_promises").insert(rows);
}

export type { Flag, Grade, ReportInput };
