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

export type AssetGroup = { id: string; name: string; icon: string; color: string; sort: number };

export type Account = {
  id: string;
  group_id: string;
  name: string;
  memo: string | null;
  opening_balance: number;
  maturity_on: string | null;
  sort: number;
  hidden: boolean;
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
