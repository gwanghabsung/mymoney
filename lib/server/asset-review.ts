// 서버에서만 쓴다. 자산 분배 진단에 넣을 숫자를 모두 코드가 센다.
// AI 는 계산하지 않는다. 여기서 만든 숫자로 말만 쓴다.
import type { SupabaseClient } from "@supabase/supabase-js";
import { USD_KRW_DEFAULT, holdingStat, plannedYear } from "../stock";
import { BASE_RATE_DEFAULT, PRODUCT_LABEL } from "../product";
import type { AssetReviewInput, Holding, ProductType } from "../types";
import { addMonths } from "./report";
import { kstNow } from "./push";

type Group = { id: string; name: string; kind: string; is_product: boolean; is_stock: boolean };
type Account = {
  id: string; group_id: string; opening_balance: number; hidden: boolean; closed_on: string | null;
  product_type: ProductType | null; rate_pct: number | null; monthly_amount: number | null;
};
type Rule = { kind: string; amount: number; active: boolean };

const num = (v: unknown) => Number(v ?? 0);
const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 1000) / 10 : 0);

async function all<T>(make: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>) {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await make(from, from + 999);
    if (error) throw new Error(error.message);
    const rows = data ?? [];
    out.push(...rows);
    if (rows.length < 1000) return out;
  }
}

/** 자산 분배를 볼 숫자를 모두 센다 */
export async function buildAssetInput(db: SupabaseClient, userId: string): Promise<AssetReviewInput> {
  const now = kstNow();
  const [groups, accounts, holdings, rules, settings, balances] = await Promise.all([
    all<Group>((a, b) => db.from("asset_groups").select("id, name, kind, is_product, is_stock").eq("user_id", userId).range(a, b)),
    all<Account>((a, b) => db.from("accounts")
      .select("id, group_id, opening_balance, hidden, closed_on, product_type, rate_pct, monthly_amount")
      .eq("user_id", userId).range(a, b)),
    all<Holding>((a, b) => db.from("holdings").select("*").eq("user_id", userId).eq("hidden", false).range(a, b)),
    all<Rule>((a, b) => db.from("recurring_rules").select("kind, amount, active").eq("user_id", userId).range(a, b)),
    db.from("settings").select("usd_krw, base_rate_pct, birth_year, monthly_income, goal_amount, goal_date")
      .eq("user_id", userId).maybeSingle().then((r) => r.data),
    db.rpc("account_balances").then((r) => (r.data ?? []) as { account_id: string; balance: number }[]),
  ]);

  const usd = num(settings?.usd_krw) || USD_KRW_DEFAULT;
  const balOf = new Map(balances.map((b) => [b.account_id, num(b.balance)]));
  const live = accounts.filter((a) => !a.hidden && !a.closed_on);
  const groupById = new Map(groups.map((g) => [g.id, g]));

  // 그룹마다 계좌 잔액과 종목 평가금액을 모은다
  const sumBy = new Map<string, number>();
  for (const a of live) sumBy.set(a.group_id, (sumBy.get(a.group_id) ?? 0) + (balOf.get(a.id) ?? num(a.opening_balance)));
  for (const h of holdings) {
    if (!h.group_id || !groupById.get(h.group_id)?.is_stock) continue;
    const v = holdingStat({ ...h, shares: num(h.shares), avg_price: num(h.avg_price), current_price: h.current_price == null ? null : num(h.current_price), dividend_manual: num(h.dividend_manual), realized: num(h.realized) }, 0, usd).value;
    sumBy.set(h.group_id, (sumBy.get(h.group_id) ?? 0) + v);
  }

  // 그룹에는 숨기기가 없다. 숨기기는 통장(accounts)과 종목(holdings) 쪽에만 있다
  const shown = groups.filter((g) => (sumBy.get(g.id) ?? 0) !== 0);
  const assetTotal = shown.filter((g) => g.kind !== "debt").reduce((t, g) => t + (sumBy.get(g.id) ?? 0), 0);
  const debtTotal = shown.filter((g) => g.kind === "debt").reduce((t, g) => t - (sumBy.get(g.id) ?? 0), 0);

  const roleOf = (g: Group): AssetReviewInput["groups"][number]["role"] =>
    g.kind === "debt" ? "빚" : g.is_product ? "상품" : g.is_stock ? "종목" : ["통장", "현금"].includes(g.name) ? "현금성" : "그 밖";

  const groupRows = shown
    .map((g) => {
      const raw = sumBy.get(g.id) ?? 0;
      const amount = g.kind === "debt" ? -raw : raw;
      return { name: g.name, role: roleOf(g), amount: Math.round(amount), pct: g.kind === "debt" ? 0 : pct(amount, assetTotal) };
    })
    .sort((a, b) => b.amount - a.amount);

  const cash = groupRows.filter((g) => g.role === "현금성").reduce((t, g) => t + g.amount, 0);

  // 최근 3달 평균 지출 (이번 달은 아직 안 끝나서 뺀다)
  const from = `${addMonths(now.month, -3)}-01`;
  const to = `${now.month}-01`;
  const months = await db.rpc("month_totals", { p_from: from, p_to: to })
    .then((r) => (r.data ?? []) as { month: string; kind: string; total: number }[]);
  const spend3 = months.filter((m) => m.kind === "expense").reduce((t, m) => t + num(m.total), 0);
  const spendAvg = Math.round(spend3 / 3);

  // 상품은 종류별로 묶고, 넣은 돈으로 가중한 평균 이율을 낸다
  const products = (["deposit", "saving", "bond", "rp"] as ProductType[]).map((t) => {
    const mine = live.filter((a) => a.product_type === t);
    const amount = mine.reduce((s, a) => s + (balOf.get(a.id) ?? num(a.opening_balance)), 0);
    const weighted = mine.reduce((s, a) => s + num(a.rate_pct) * (balOf.get(a.id) ?? num(a.opening_balance)), 0);
    return {
      label: PRODUCT_LABEL[t], count: mine.length, amount: Math.round(amount),
      avg_rate_pct: amount > 0 ? Math.round((weighted / amount) * 100) / 100 : null,
    };
  }).filter((p) => p.count > 0);

  const stockRows = holdings.filter((h) => h.group_id && groupById.get(h.group_id)?.is_stock);
  const stats = stockRows.map((h) => holdingStat({ ...h, shares: num(h.shares), avg_price: num(h.avg_price), current_price: h.current_price == null ? null : num(h.current_price), dividend_manual: num(h.dividend_manual), realized: num(h.realized) }, 0, usd));
  const stockCost = stats.reduce((t, s) => t + s.cost, 0);
  const stockValue = stats.reduce((t, s) => t + s.value, 0);

  const goalAmount = num(settings?.goal_amount);
  const left = Math.max(0, goalAmount - (assetTotal - debtTotal));
  const due = settings?.goal_date ? String(settings.goal_date).slice(0, 7) : null;
  const monthsLeft = due
    ? (Number(due.slice(0, 4)) - Number(now.month.slice(0, 4))) * 12 + (Number(due.slice(5, 7)) - Number(now.month.slice(5, 7)))
    : null;

  const saving = live.filter((a) => a.product_type === "saving").reduce((t, a) => t + num(a.monthly_amount), 0);
  const fixed = rules.filter((r) => r.active && r.kind === "expense").reduce((t, r) => t + num(r.amount), 0);

  return {
    made_on: now.month,
    age: settings?.birth_year ? new Date().getFullYear() - Number(settings.birth_year) + 1 : null,
    net_worth: Math.round(assetTotal - debtTotal),
    asset_total: Math.round(assetTotal),
    debt_total: Math.round(debtTotal),
    groups: groupRows,
    cash: Math.round(cash),
    cash_months: spendAvg > 0 ? Math.round((cash / spendAvg) * 10) / 10 : null,
    monthly_income: num(settings?.monthly_income),
    monthly_spend_avg3: spendAvg,
    monthly_saving: Math.round(saving),
    monthly_fixed: Math.round(fixed),
    products,
    stocks: stockRows.length
      ? {
        value: Math.round(stockValue),
        cost: Math.round(stockCost),
        gain_pct: stockCost > 0 ? Math.round(((stockValue - stockCost) / stockCost) * 1000) / 10 : 0,
        planned_dividend_year: Math.round(stockRows.reduce((t, h) => t + plannedYear({ ...h, shares: num(h.shares), dps: num(h.dps) }, usd), 0)),
      }
      : null,
    goal: goalAmount > 0
      ? {
        amount: goalAmount,
        left: Math.round(left),
        months_left: monthsLeft,
        need_monthly: monthsLeft && monthsLeft > 0 ? Math.round(left / monthsLeft) : null,
      }
      : null,
    base_rate_pct: num(settings?.base_rate_pct) || BASE_RATE_DEFAULT,
  };
}
