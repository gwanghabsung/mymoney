"use client";

import { useMemo } from "react";
import useSWR, { mutate } from "swr";
import { useReady } from "./ready";
import { callApi } from "./push-client";
import { sb } from "./supabase";
import { holdingStat } from "./stock";
import { addMonths, monthStart } from "./format";
import { buildUtility, utilCatIds, utilMonths, type UtilTx } from "./utility";
import type { RecurringRule } from "./recurring";
import type {
  Account, AssetGroup, AssetReview, Budget, CatKind, Category, DividendGoal, Holding, Kind, Report, Total, Trade, Tx,
  TxInput,
} from "./types";

// ───────── 읽기 ─────────

/** 로그인 준비가 끝나기 전에는 요청하지 않는 useSWR */
function useData<T>(key: unknown[] | null, fetcher: () => Promise<T>) {
  const ready = useReady();
  return useSWR(ready && key ? key : null, fetcher);
}

async function must<T>(p: PromiseLike<{ data: T | null; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await p;
  if (error) throw new Error(error.message);
  return data as T;
}

/** Supabase 한 번 요청은 1000줄까지라 나눠서 모두 받음 */
async function allRows<T>(make: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>) {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const rows = await must(make(from, from + 999));
    out.push(...rows);
    if (rows.length < 1000) return out;
  }
}

export function useCategories() {
  return useData(["categories"], () =>
    must<Category[]>(sb().from("categories").select("*").order("sort").order("created_at")),
  );
}

export type AccountsData = { groups: AssetGroup[]; accounts: (Account & { balance: number })[] };

export function useAccounts() {
  return useData(["accounts"], async (): Promise<AccountsData> => {
    const [groups, accounts, balances] = await Promise.all([
      must<AssetGroup[]>(sb().from("asset_groups").select("*").order("sort")),
      must<Account[]>(sb().from("accounts").select("*").order("sort").order("created_at")),
      must<{ account_id: string; balance: number }[]>(sb().rpc("account_balances")),
    ]);
    const bal = new Map(balances.map((b) => [b.account_id, Number(b.balance)]));
    return {
      groups,
      accounts: accounts.map((a) => ({
        ...a,
        opening_balance: Number(a.opening_balance),
        rate_pct: a.rate_pct == null ? null : Number(a.rate_pct),
        monthly_amount: a.monthly_amount == null ? null : Number(a.monthly_amount),
        closed_amount: a.closed_amount == null ? null : Number(a.closed_amount),
        closed_principal: a.closed_principal == null ? null : Number(a.closed_principal),
        closed_interest: a.closed_interest == null ? null : Number(a.closed_interest),
        tax_pct: Number(a.tax_pct ?? 15.4),
        balance: bal.get(a.id) ?? Number(a.opening_balance),
      })),
    };
  });
}

/** 주식 종목 기록 전체 */
export function useHoldings() {
  return useData(["holdings"], () =>
    must<Holding[]>(sb().from("holdings").select("*").order("sort").order("created_at")).then((rows) =>
      rows.map((r) => ({
        ...r,
        shares: Number(r.shares),
        avg_price: Number(r.avg_price),
        current_price: r.current_price == null ? null : Number(r.current_price),
        dividend_manual: Number(r.dividend_manual ?? 0),
        realized: Number(r.realized ?? 0),
        dps: Number(r.dps ?? 0),
      })),
    ),
  );
}

/** 매매 기록 전체. 개수가 적어 한 번에 받아 화면에서 종목별로 가른다 */
export function useTrades() {
  return useData(["trades"], () =>
    allRows<Trade>((a, b) =>
      sb().from("trades").select("*")
        .order("traded_on", { ascending: false }).order("created_at", { ascending: false }).range(a, b),
    ).then((rows) => rows.map((r) => ({ ...r, shares: Number(r.shares), price: Number(r.price), fee: Number(r.fee ?? 0) }))),
  );
}

/** 매매를 적으면 보유량·평단·실현 손익이 서버에서 다시 계산된다 */
export async function saveTrade(t: Partial<Trade> & { holding_id: string; kind: Trade["kind"] }) {
  const { id, ...row } = t;
  if (id) await must(sb().from("trades").update(row).eq("id", id).select());
  else await must(sb().from("trades").insert(row).select());
  await mutate(["trades"]);
  await mutate(["holdings"]);
}

export async function deleteTrade(id: string) {
  await must(sb().from("trades").delete().eq("id", id).select("id"));
  await mutate(["trades"]);
  await mutate(["holdings"]);
}

/** 한 달 기록 전체 (최신순) */
export function useMonthTx(month: string) {
  return useData(["tx", month], () => {
    const from = monthStart(month).toISOString();
    const to = monthStart(addMonths(month, 1)).toISOString();
    return allRows<Tx>((a, b) =>
      sb().from("transactions").select("*").gte("occurred_at", from).lt("occurred_at", to)
        .order("occurred_at", { ascending: false }).range(a, b),
    ).then((rows) => rows.map((r) => ({ ...r, amount: Number(r.amount) })));
  });
}

/** 한 자산의 기록 (보낸 것·받은 것 모두). 최근부터 limit 개 */
export function useAccountTx(id: string | null, limit = 200) {
  return useData(id ? ["acc-tx", id, limit] : null, () =>
    must<Tx[]>(
      sb().from("transactions").select("*")
        .or(`account_id.eq.${id},to_account_id.eq.${id}`)
        .order("occurred_at", { ascending: false }).limit(limit),
    ).then((rows) => rows.map((r) => ({ ...r, amount: Number(r.amount) }))),
  );
}

/**
 * 관리비 묶음에 든 카테고리의 기록 (fromMonth 부터 지금까지).
 * 항목이 열 개 안팎이라 몇 달치를 받아도 줄이 적다.
 */
export function useUtilityTx(catIds: string[], fromMonth: string) {
  const key = catIds.slice().sort().join(",");
  return useData(catIds.length ? ["util-tx", key, fromMonth] : null, () =>
    allRows<UtilTx>((a, b) =>
      sb().from("transactions").select("amount, occurred_at, memo, category_id")
        .eq("kind", "expense").in("category_id", catIds)
        .gte("occurred_at", monthStart(fromMonth).toISOString())
        .order("occurred_at", { ascending: false }).range(a, b),
    ).then((rows) => rows.map((r) => ({ ...r, amount: Number(r.amount) }))),
  );
}

/** 관리비 화면이 쓰는 것 한 묶음: 카테고리 + 정기지출 + 실제로 나간 돈 */
export function useUtility() {
  const { data: cats } = useCategories();
  const { data: rules } = useRecurring();
  const months = useMemo(() => utilMonths(), []);
  const ids = useMemo(() => utilCatIds(cats), [cats]);
  const { data: txs } = useUtilityTx(ids, months[0]);
  return {
    utility: useMemo(() => buildUtility(cats, rules, txs), [cats, rules, txs]),
    /** 카테고리와 정기지출이 오면 화면을 그린다. 지난 금액은 조금 늦게 채워져도 된다 */
    ready: !!cats && !!rules,
    counting: !txs,
  };
}

export function useBudgets(month: string) {
  return useData(["budgets", month], () =>
    must<Budget[]>(sb().from("budgets").select("*").eq("month", month)).then((rows) =>
      rows.map((r) => ({ ...r, amount: Number(r.amount) })),
    ),
  );
}

/** [from, to) 달 범위의 달별·카테고리별 합계. 줄이 1000개를 넘어도 나눠서 모두 받는다 */
export function useTotals(fromMonth: string, toMonthExclusive: string) {
  return useData(["totals", fromMonth, toMonthExclusive], () =>
    allRows<Total>((a, b) =>
      sb().rpc("category_month_totals", { p_from: `${fromMonth}-01`, p_to: `${toMonthExclusive}-01` }).range(a, b),
    ).then((rows) => rows.map((r) => ({ ...r, total: Number(r.total) }))),
  );
}

/** 날짜 범위 하나를 통째로 더한 카테고리별 합계. 달로 나누지 않아 몇 해치를 봐도 줄이 적다 */
export type RangeTotal = Omit<Total, "month">;
export function useRangeTotals(from: string | null, to: string | null) {
  return useData(from && to ? ["range-totals", from, to] : null, () =>
    allRows<RangeTotal>((a, b) =>
      sb().rpc("category_range_totals", { p_from: from, p_to: to }).range(a, b),
    ).then((rows) => rows.map((r) => ({ ...r, total: Number(r.total) }))),
  );
}

export type MonthTotal = { month: string; kind: CatKind; total: number; cnt: number };
/** 기간 안의 달마다 수입·지출만. 카테고리로 나누지 않아 한 해에 24줄 */
export function useMonthTotals(from: string | null, to: string | null) {
  return useData(from && to ? ["month-totals", from, to] : null, () =>
    allRows<MonthTotal>((a, b) => sb().rpc("month_totals", { p_from: from, p_to: to }).range(a, b))
      .then((rows) => rows.map((r) => ({ ...r, total: Number(r.total) }))),
  );
}

export type TxSpan = { first_on: string | null; last_on: string | null; cnt: number };
/** 기록이 언제부터 언제까지 있는지 */
export function useTxSpan() {
  return useData(["tx-span"], () =>
    must<TxSpan[]>(sb().rpc("tx_span")).then((rows) => rows?.[0] ?? { first_on: null, last_on: null, cnt: 0 }),
  );
}

export function useDividendGoal() {
  return useData(["dividend-goal"], () => must<DividendGoal | null>(sb().from("dividend_goal").select("*").maybeSingle()));
}

export type DivTx = {
  id: string; amount: number; amount_usd: number | null; occurred_at: string; memo: string | null;
  account_id: string | null; source: string; ticker: string | null; holding_id: string | null;
};

/** 배당 카테고리(세부 포함)의 수입 기록 전체. 개수가 적어 한 번에 받아 화면에서 계산한다. */
export function useDividendTx(categoryIds: string[]) {
  const key = categoryIds.slice().sort().join(",");
  return useData(categoryIds.length ? ["div-tx", key] : null, () =>
    allRows<DivTx>((a, b) =>
      sb().from("transactions").select("id, amount, amount_usd, occurred_at, memo, account_id, source, ticker, holding_id")
        .eq("kind", "income").in("category_id", categoryIds)
        .order("occurred_at", { ascending: false }).range(a, b),
    ).then((rows) => rows.map((r) => ({
      ...r, amount: Number(r.amount), amount_usd: r.amount_usd == null ? null : Number(r.amount_usd),
    }))),
  );
}

export async function saveDividendGoal(patch: Partial<DividendGoal>) {
  await must(sb().from("dividend_goal").upsert(patch, { onConflict: "user_id" }).select());
  await mutate(["dividend-goal"]);
}

export function useRecurring() {
  return useData(["recurring"], () =>
    must<RecurringRule[]>(sb().from("recurring_rules").select("*").order("day_of_month"))
      .then((rows) => rows.map((r) => ({ ...r, amount: Number(r.amount) }))),
  );
}

export async function saveRecurring(r: Partial<RecurringRule> & { kind: RecurringRule["kind"]; amount: number; day_of_month: number }) {
  const { id, ...row } = r;
  if (id) await must(sb().from("recurring_rules").update(row).eq("id", id).select());
  else await must(sb().from("recurring_rules").insert(row).select());
  await mutate(["recurring"]);
}

export async function deleteRecurring(id: string) {
  await must(sb().from("recurring_rules").delete().eq("id", id).select());
  await mutate(["recurring"]);
}

export type InboxItem = {
  id: string;
  source: "sms" | "paste" | "recurring" | "dividend";
  raw_text: string | null;
  parsed: {
    kind?: RecurringRule["kind"]; amount?: number; category_id?: string | null;
    account_id?: string | null; to_account_id?: string | null; memo?: string | null;
    occurred_at?: string; rule_id?: string;
  };
  status: "pending" | "approved" | "rejected";
  created_at: string;
};

export function useInbox(status: InboxItem["status"]) {
  return useData(["inbox", status], () =>
    must<InboxItem[]>(sb().from("inbox_items").select("*").eq("status", status).order("created_at", { ascending: false })),
  );
}

/** 적어 둔 적 있는 가게 이름이면 그때 고른 카테고리를 추측해 준다 */
export function useCategoryGuess(memos: string[]) {
  const list = [...new Set(memos.filter(Boolean))];
  const key = list.slice().sort().join("|");
  return useData(list.length ? ["guess", key] : null, async () => {
    const rows = await must<{ memo: string | null; category_id: string | null }[]>(
      sb().from("transactions").select("memo, category_id").in("memo", list)
        .not("category_id", "is", null).order("occurred_at", { ascending: false }).limit(300),
    );
    const map: Record<string, string> = {};
    for (const r of rows) if (r.memo && r.category_id && !map[r.memo]) map[r.memo] = r.category_id;
    return map;
  });
}

/** 붙여 넣은 글을 확인 대기로 넣는다 */
export async function addPastedInbox(text: string, parsed: Record<string, unknown>) {
  await must(sb().from("inbox_items").insert({ source: "paste", raw_text: text, status: "pending", parsed }).select());
  await refreshInbox();
}

/** 단축어 열쇠를 새로 만든다 (전에 만든 단축어는 더 이상 안 통함) */
export async function newWebhookToken() {
  const token = crypto.randomUUID().replaceAll("-", "");
  await must(sb().from("settings").upsert({ webhook_token: token }, { onConflict: "user_id" }).select());
  await mutate(["settings"]);
  return token;
}

const refreshInbox = () => mutate((key) => Array.isArray(key) && (key[0] === "inbox" || key[0] === "inbox-count"));

/** 확인 대기 기록을 진짜 기록으로 옮긴다 */
export async function approveInbox(item: InboxItem) {
  const p = item.parsed ?? {};
  await must(sb().from("transactions").insert({
    kind: p.kind ?? "expense",
    amount: p.amount ?? 0,
    occurred_at: p.occurred_at ?? new Date().toISOString(),
    category_id: p.category_id ?? null,
    account_id: p.account_id ?? null,
    to_account_id: p.to_account_id ?? null,
    memo: p.memo ?? null,
    source: item.source,
  }).select());
  // 금액을 고쳐 넣었으면 그 값으로 남긴다 (기록했어요 목록이 실제와 맞도록)
  await must(sb().from("inbox_items").update({ status: "approved", parsed: p }).eq("id", item.id).select());
  await refreshMoney();
  await refreshInbox();
}

export async function rejectInbox(id: string) {
  await must(sb().from("inbox_items").update({ status: "rejected" }).eq("id", id).select());
  await refreshInbox();
}

export type Settings = {
  budget_alerts: boolean;
  thresholds: number[];
  nightly_reminder: boolean;
  reminder_hour: number;
  inbox_alert: boolean;
  report_alert: boolean;
  webhook_token: string;
  /** 상품 성적을 견줄 한국 기준금리 % */
  base_rate_pct: number;
  /** 달러 종목을 원으로 바꿀 환율 */
  usd_krw: number;
  /** 마이페이지 */
  nickname: string | null;
  birth_year: number | null;
  goal_amount: number;
  goal_label: string | null;
  /** 언제까지 모으고 싶은지 (그달 1일로 둔다) */
  goal_date: string | null;
  monthly_income: number;
  joined_on: string;
};

const SETTINGS_COLS = "budget_alerts, thresholds, nightly_reminder, reminder_hour, inbox_alert, report_alert,"
  + " webhook_token, base_rate_pct, usd_krw, nickname, birth_year, goal_amount, goal_label, goal_date,"
  + " monthly_income, joined_on";

export function useSettings() {
  return useData(["settings"], async () => {
    const { data, error } = await sb().from("settings").select(SETTINGS_COLS).maybeSingle();
    if (!error) return data as Settings | null;
    // 새 마이그레이션을 아직 안 돌렸으면 없는 칸 때문에 통째로 막힌다. 있는 것만 받아 화면은 살려 둔다
    if (!/does not exist|Could not find/i.test(error.message)) throw new Error(error.message);
    console.warn("settings: 아직 없는 칸이 있어요. supabase/migrations 를 실행해 주세요.", error.message);
    return must<Settings | null>(sb().from("settings").select("*").maybeSingle());
  });
}

/** 바로 화면에 반영하고 저장한다 */
export async function saveSettings(patch: Partial<Settings>) {
  await mutate(["settings"], (cur: Settings | null | undefined) => (cur ? { ...cur, ...patch } : cur), { revalidate: false });
  await must(sb().from("settings").upsert(patch, { onConflict: "user_id" }).select());
  await mutate(["settings"]);
}

/** 그달 리포트 하나 */
export function useReport(month: string) {
  return useData(["report", month], () =>
    must<Report | null>(sb().from("reports").select("*").eq("month", month).maybeSingle()));
}

/** 리포트가 있는 달 목록 (최신순) */
export function useReportMonths() {
  return useData(["report-months"], () =>
    must<{ month: string; grade: string }[]>(sb().from("reports").select("month, grade").order("month", { ascending: false })));
}

/** 리포트를 만들거나 다시 쓴다. 서버가 Claude 를 부른다 */
export async function makeReport(month: string, rewrite = false) {
  await callApi("/api/report/run", { month, rewrite });
  await mutate(["report", month]);
  await mutate(["report-months"]);
}

export type MemoHint = { memo: string; cnt: number; last_at: string };

/** 전에 적어 둔 메모에서 고른 추천. 두 글자 이상 쳤을 때만 찾는다 */
export function useMemoHints(q: string, kind: Kind) {
  const key = q.trim();
  return useData(key.length >= 1 ? ["memo-hint", kind, key] : null, () =>
    must<MemoHint[]>(sb().rpc("memo_suggest", { p_q: key, p_kind: kind })));
}

/** 가장 최근 자산 분배 진단 하나 */
export function useAssetReview() {
  return useData(["asset-review"], () =>
    must<AssetReview | null>(
      sb().from("asset_reviews").select("*").order("created_at", { ascending: false }).limit(1).maybeSingle(),
    ));
}

/** AI 에게 자산 분배를 봐 달라고 한다 */
export async function makeAssetReview() {
  await callApi("/api/assets/review");
  await mutate(["asset-review"]);
}

export function useInboxCount() {
  return useData(["inbox-count"], async () => {
    const { count, error } = await sb().from("inbox_items").select("id", { count: "exact", head: true }).eq("status", "pending");
    if (error) throw new Error(error.message);
    return count ?? 0;
  });
}

// ───────── 쓰기 ─────────

const refreshMoney = () =>
  mutate((key) => Array.isArray(key)
    && ["tx", "acc-tx", "totals", "range-totals", "month-totals", "tx-span", "accounts", "div-tx", "util-tx"]
      .includes(key[0] as string));

export async function saveTx(input: TxInput) {
  const { id, ...row } = input;
  if (id) await must(sb().from("transactions").update(row).eq("id", id).select());
  else await must(sb().from("transactions").insert(row).select());
  await refreshMoney();
  // 지출이면 서버가 예산 단계(50·75·90%)를 확인하고 필요하면 알림을 보낸다. 실패해도 기록에는 영향 없음
  if (row.kind === "expense") callApi("/api/push/budget").catch((e) => console.warn("budget alert", e));
}

export async function deleteTx(id: string) {
  await must(sb().from("transactions").delete().eq("id", id).select());
  await refreshMoney();
}

export async function saveCategory(c: Partial<Category> & { name: string; kind: Category["kind"] }) {
  const { id, ...row } = c;
  if (id) await must(sb().from("categories").update(row).eq("id", id).select());
  else await must(sb().from("categories").insert(row).select());
  await mutate(["categories"]);
}

/** 받은 차례대로 sort 를 1,2,3... 으로 다시 매긴다 */
export async function reorderCategories(ids: string[]) {
  await mutate(["categories"], (cur: Category[] | undefined) =>
    cur?.map((c) => { const i = ids.indexOf(c.id); return i < 0 ? c : { ...c, sort: i + 1 }; }), { revalidate: false });
  await Promise.all(ids.map((id, i) => must(sb().from("categories").update({ sort: i + 1 }).eq("id", id).select("id"))));
  await mutate(["categories"]);
}

/** 이 카테고리로 기록한 건수 */
export async function countTxOfCategory(id: string) {
  const { count, error } = await sb().from("transactions").select("id", { count: "exact", head: true }).eq("category_id", id);
  if (error) throw new Error(error.message);
  return count ?? 0;
}

/** 이 카테고리(세부 포함)에 딸린 것이 얼마나 되는지. 지우기 전에 보여 준다 */
export async function countCategoryUse(ids: string[]) {
  const [tx, rules] = await Promise.all([
    sb().from("transactions").select("id", { count: "exact", head: true }).in("category_id", ids),
    sb().from("recurring_rules").select("id", { count: "exact", head: true }).in("category_id", ids),
  ]);
  if (tx.error) throw new Error(tx.error.message);
  if (rules.error) throw new Error(rules.error.message);
  return { tx: tx.count ?? 0, rules: rules.count ?? 0 };
}

/**
 * 카테고리를 지운다. 적어 둔 기록과 정기지출은 moveTo 로 옮겨 남긴다.
 * alsoIds 에 세부 카테고리 id 를 같이 넘기면 그 기록까지 옮긴다 (세부는 DB 에서 함께 지워진다).
 */
export async function deleteCategory(id: string, moveTo: string | null, alsoIds: string[] = []) {
  const ids = [id, ...alsoIds];
  await must(sb().from("transactions").update({ category_id: moveTo }).in("category_id", ids).select("id"));
  if (moveTo) await must(sb().from("recurring_rules").update({ category_id: moveTo }).in("category_id", ids).select("id"));
  await must(sb().from("categories").delete().eq("id", id).select("id"));
  await mutate(["categories"]);
  await mutate(["recurring"]);
  await refreshMoney();
}

export async function saveBudgets(month: string, rows: { category_id: string; amount: number }[]) {
  const keep = rows.filter((r) => r.amount > 0);
  const drop = rows.filter((r) => r.amount <= 0).map((r) => r.category_id);
  if (keep.length)
    await must(
      sb().from("budgets").upsert(keep.map((r) => ({ month, ...r })), { onConflict: "user_id,month,category_id" }).select(),
    );
  if (drop.length) await must(sb().from("budgets").delete().eq("month", month).in("category_id", drop).select());
  await mutate(["budgets", month]);
}

/** 리포트의 예산 제안을 다음 달 예산에 넣는다 */
export async function applyBudget(month: string, categoryId: string, amount: number) {
  await must(sb().from("budgets").upsert({ month, category_id: categoryId, amount }, { onConflict: "user_id,month,category_id" }).select());
  await mutate(["budgets", month]);
}

export async function saveAccount(a: Partial<Account> & { name: string; group_id: string }) {
  const { id, ...row } = a;
  if (id) await must(sb().from("accounts").update(row).eq("id", id).select());
  else await must(sb().from("accounts").insert(row).select());
  await mutate(["accounts"]);
}

export async function saveGroup(g: Partial<AssetGroup> & { name: string }) {
  const { id, ...row } = g;
  if (id) await must(sb().from("asset_groups").update(row).eq("id", id).select());
  else await must(sb().from("asset_groups").insert(row).select());
  await mutate(["accounts"]);
}

/** 보유량·평단·실현 손익은 매매 기록에서 서버가 세므로 여기서는 보내지 않는다 */
export async function saveHolding(h: Omit<Partial<Holding>, "shares" | "avg_price" | "realized"> & { name: string }) {
  const { id, ...row } = h;
  let saved = id;
  if (id) await must(sb().from("holdings").update(row).eq("id", id).select());
  else saved = (await must<{ id: string }[]>(sb().from("holdings").insert(row).select("id")))[0]?.id;
  await mutate(["holdings"]);
  return saved;
}

export async function deleteHolding(id: string) {
  await must(sb().from("holdings").delete().eq("id", id).select("id"));
  await mutate(["holdings"]);
}

// ───────── 계산 도우미 ─────────

/** 순자산 = 살아 있는 계좌 잔액(빚은 마이너스) + 종목 그룹에 적어 둔 평가금액 */
export function netWorthOf(data: AccountsData | undefined, holdings: Holding[] | undefined, usdKrw: number) {
  if (!data) return 0;
  const stockGroups = new Set(data.groups.filter((g) => g.is_stock).map((g) => g.id));
  const accounts = data.accounts.filter((a) => !a.hidden && !a.closed_on).reduce((s, a) => s + a.balance, 0);
  const stocks = (holdings ?? [])
    .filter((h) => !h.hidden && h.group_id && stockGroups.has(h.group_id))
    .reduce((s, h) => s + holdingStat(h, 0, usdKrw).value, 0);
  return accounts + stocks;
}

/**
 * 지출 결제수단으로 쓸 수 있는 계좌.
 * 예·적금·채권·RP 와 증권 계좌에서는 돈을 쓰는 게 아니라 옮기는 것이라 뺀다.
 * keep 은 이미 그렇게 적어 둔 기록을 고칠 때 그 계좌를 남겨 두려고 쓴다.
 */
export function spendableAccounts<T extends { id: string; group_id: string }>(
  data: AccountsData | undefined, list: T[], keep?: string | null,
) {
  const blocked = new Set((data?.groups ?? []).filter((g) => g.is_product || g.is_stock).map((g) => g.id));
  const out = list.filter((a) => a.id === keep || !blocked.has(a.group_id));
  return out.length ? out : list;
}

/** 매달 또박또박 넣는 돈 = 굴리는 적립식 상품의 월 납입액 합계 */
export const monthlySavingOf = (data: AccountsData | undefined) =>
  (data?.accounts ?? [])
    .filter((a) => !a.hidden && !a.closed_on && a.product_type === "saving")
    .reduce((s, a) => s + Number(a.monthly_amount ?? 0), 0);


/**
 * 같은 배열로 또 물어보면 만들어 둔 맵을 그대로 준다.
 * SWR 은 데이터가 안 바뀌면 같은 배열을 주므로, 줄마다 맵을 새로 만들지 않게 된다.
 */
const mapCache = new WeakMap<object, Map<string, unknown>>();
export function byId<T extends { id: string }>(list: T[] | undefined): Map<string, T> {
  if (!list) return new Map();
  const hit = mapCache.get(list);
  if (hit) return hit as Map<string, T>;
  const made = new Map(list.map((x) => [x.id, x]));
  mapCache.set(list, made as Map<string, unknown>);
  return made;
}

/** 세부 카테고리 id -> 큰 카테고리 id */
export function topOf(cats: Category[] | undefined, id: string | null) {
  if (!id) return null;
  const c = byId(cats).get(id);
  return c ? c.parent_id ?? c.id : null;
}
