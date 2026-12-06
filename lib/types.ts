export type Kind = "expense" | "income" | "transfer";
export type CatKind = "expense" | "income";

export type Category = {
  id: string;
  kind: CatKind;
  parent_id: string | null;
  name: string;
  icon: string;
  color: string;
  is_fixed: boolean;
  /** 이 큰 카테고리는 '관리비' 섹션으로 묶는다 (공과금·통신·구독) */
  is_utility: boolean;
  sort: number;
  hidden: boolean;
};

/** kind "debt" 그룹은 빚. 잔액을 마이너스로 저장하고 화면에는 "남은 빚"으로 보여 준다. */
export type AssetGroup = { id: string; name: string; icon: string; color: string; sort: number; kind: "asset" | "debt"; is_product: boolean; is_stock: boolean };

export type DividendGoal = {
  target_monthly: number;
  target_date: string;
  yield_mode: "manual" | "trailing" | "planned";
  yield_pct: number;
  principal_group_ids: string[];
  category_id: string | null;
  /** 원금을 어디서 볼지. holdings = 배당주 종목, groups = 고른 자산 그룹 */
  principal_mode: "holdings" | "groups";
};

/** 예금·적금·채권·RP 는 상품 단위로 기록한다 (이율·만기·세금) */
export type ProductType = "deposit" | "saving" | "bond" | "rp";

export type Account = {
  id: string;
  group_id: string;
  name: string;
  memo: string | null;
  opening_balance: number;
  sort: number;
  hidden: boolean;
  /** 안 쓰는 통장. 잔액은 순자산에 그대로 들어가고 입력할 때만 뒤로 빠진다 */
  active: boolean;
  product_type: ProductType | null;
  rate_pct: number | null;
  started_on: string | null;
  maturity_on: string | null;
  monthly_amount: number | null;
  /** RP 임의형처럼 만기일 없이 아무 때나 파는 상품 */
  open_ended: boolean;
  tax_pct: number;
  closed_on: string | null;
  closed_amount: number | null;
  /** 끝낸 상품에 실제로 넣은 돈 모두 */
  closed_principal: number | null;
  /** 끝낸 상품에서 실제로 손에 들어온 이자 (세금 뗀 뒤) */
  closed_interest: number | null;
};

/** 주식·ETF·코인 종목 하나. 주식 그룹(is_stock)에 든 자산은 종목 단위로 기록한다. */
/** 배당 주기 */
export type PayFreq = "weekly" | "monthly" | "quarterly" | "semiannual" | "annual";

export type Holding = {
  id: string;
  group_id: string | null;
  name: string;
  ticker: string | null;
  currency: "KRW" | "USD";
  shares: number;
  avg_price: number;
  current_price: number | null;
  price_on: string | null;
  is_dividend: boolean;
  /** 배당을 얼마나 자주 주는지 */
  pay_freq: PayFreq | null;
  /** 한 번에 1주당 받는 배당 (그 종목의 통화, 세금 떼기 전) */
  dps: number;
  /** 앱에 기록하기 전에 받은 배당 (원) */
  dividend_manual: number;
  /** 팔아서 실제로 번 돈. 매매 기록에서 저절로 센다 */
  realized: number;
  memo: string | null;
  sort: number;
  hidden: boolean;
};

/** 종목 하나의 매수·매도 한 건. 여기서 보유량과 평단을 다시 센다 */
export type Trade = {
  id: string;
  holding_id: string;
  kind: "buy" | "sell";
  traded_on: string;
  shares: number;
  price: number;
  fee: number;
  memo: string | null;
  created_at: string;
};

export type Tx = {
  id: string;
  kind: Kind;
  /** 원. 달러로 들어온 돈은 들어온 날 환율로 바꿔 넣은 값 */
  amount: number;
  /** 달러로 들어왔으면 그 달러 금액. null 이면 원으로 들어온 평범한 기록 */
  amount_usd: number | null;
  occurred_at: string;
  category_id: string | null;
  account_id: string | null;
  to_account_id: string | null;
  memo: string | null;
  source: string;
  ticker: string | null;
  /** 배당금을 어느 종목에서 받았는지. 고르면 짐작보다 이게 먼저다 */
  holding_id: string | null;
};

export type TxInput = Omit<Tx, "id" | "source" | "ticker"> & { id?: string };

export type Budget = { id: string; month: string; category_id: string | null; amount: number };

export type Total = {
  month: string;
  kind: CatKind;
  category_id: string | null;
  parent_category_id: string | null;
  total: number;
  cnt: number;
};

// ───────── AI 월간 리포트 ─────────

export type Grade = "잘했어요" | "아쉬워요" | "정신 차려요";
export type Flag = { type: string; level: "firm" | "warn" } & Record<string, unknown>;

/** 코드가 계산해 AI 에게 보내는 숫자. AI 는 이 숫자만 쓴다 */
export type ReportInput = {
  month: string;
  grade: Grade;
  days_in_month: number;
  missing_record_days: number;
  income_total: number;
  expense_total: number;
  saved: number;
  saving_rate_pct: number;
  last_month: { expense_total: number; diff: number };
  budget: { total: number; used_pct: number; left: number };
  categories: {
    name: string; is_fixed: boolean; spent: number; budget: number; used_pct: number;
    last_month: number; diff_vs_last: number; avg_3m: number; count: number;
    subs?: { name: string; spent: number; count: number }[];
    top_merchants?: { name: string; spent: number; count: number }[];
  }[];
  flags: Flag[];
  previous_promises: { text: string; result: "지켰어요" | "못 지켰어요"; actual: number }[];
  dividend?: { goal_monthly: number; expected_monthly: number; progress_pct: number; buy_plan_this_month: number; bought_this_month: number };
};

/** AI 가 쓴 글 */
export type ReportOutput = {
  grade: string;
  headline: string;
  summary: string;
  praise: { title: string; detail: string }[];
  scold: { category: string; fact: string; why: string; rule: string }[];
  promise_check?: { promise: string; result: string; comment: string }[];
  next_actions: { text: string; category?: string; kind: string; limit?: number }[];
  budget_suggestions?: { category: string; current: number; suggested: number; reason: string }[];
  closing: string;
};

export type Report = {
  id: string;
  month: string;
  grade: Grade;
  input: ReportInput;
  output: ReportOutput;
  model: string;
  rewrite_count: number;
  created_at: string;
};

// ───────── AI 자산 분배 진단 ─────────

/** 코드가 세어 AI 에게 보내는 숫자. AI 는 이 숫자만 쓴다 */
export type AssetReviewInput = {
  made_on: string;
  age: number | null;
  net_worth: number;
  asset_total: number;
  debt_total: number;
  /** 그룹마다 얼마가 들어 있는지와 자산에서 차지하는 비율 */
  groups: { name: string; role: "현금성" | "상품" | "종목" | "그 밖" | "빚"; amount: number; pct: number }[];
  /** 바로 꺼내 쓸 수 있는 돈 (통장·현금 그룹 합계) */
  cash: number;
  /** 비상금이 한 달 지출의 몇 달치인지 */
  cash_months: number | null;
  monthly_income: number;
  monthly_spend_avg3: number;
  monthly_saving: number;
  monthly_fixed: number;
  products: { label: string; count: number; amount: number; avg_rate_pct: number | null }[];
  stocks: { value: number; cost: number; gain_pct: number; planned_dividend_year: number } | null;
  goal: { amount: number; left: number; months_left: number | null; need_monthly: number | null } | null;
  base_rate_pct: number;
};

export type AssetReviewOutput = {
  headline: string;
  summary: string;
  good: { title: string; detail: string }[];
  risks: { title: string; fact: string; why: string; fix: string }[];
  moves: { text: string; why: string }[];
  closing: string;
};

export type AssetReview = {
  id: string;
  input: AssetReviewInput;
  output: AssetReviewOutput;
  model: string;
  created_at: string;
};
