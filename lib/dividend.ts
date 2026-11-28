import type { Category, DividendGoal } from "./types";

/** 배당 카테고리(큰 카테고리와 그 세부)를 찾는다. 목표에서 고른 게 없으면 이름이 "배당금"인 수입 카테고리. */
export function dividendCats(cats: Category[] | undefined, goal: DividendGoal | null | undefined) {
  const list = cats ?? [];
  const top = (goal?.category_id && list.find((c) => c.id === goal.category_id && !c.parent_id))
    ?? list.find((c) => c.kind === "income" && !c.parent_id && c.name === "배당금");
  if (!top) return { top: null, ids: [] as string[] };
  return { top, ids: [top.id, ...list.filter((c) => c.parent_id === top.id).map((c) => c.id)] };
}
