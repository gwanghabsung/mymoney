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
  sort: number;
  hidden: boolean;
};

/** kind "debt" 그룹은 빚. 잔액을 마이너스로 저장하고 화면에는 "남은 빚"으로 보여 준다. */
export type AssetGroup = { id: string; name: string; icon: string; color: string; sort: number; kind: "asset" | "debt"; is_product: boolean };

export type DividendGoal = {
  target_monthly: number;
  target_date: string;
  yield_mode: "manual" | "trailing";
  yield_pct: number;
  principal_group_ids: string[];
  category_id: string | null;
};

/** 예금·적금·채권은 상품 단위로 기록한다 (이율·만기·세금) */
export type ProductType = "deposit" | "saving" | "bond";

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
  tax_pct: number;
  closed_on: string | null;
  closed_amount: number | null;
};

export type Tx = {
  id: string;
  kind: Kind;
  amount: number;
  occurred_at: string;
  category_id: string | null;
  account_id: string | null;
  to_account_id: string | null;
  memo: string | null;
  source: string;
  ticker: string | null;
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
