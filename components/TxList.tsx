"use client";

import { byId, useAccounts, useCategories } from "@/lib/data";
import { dateKey, dayLabel, hhmm, usd, won } from "@/lib/format";
import type { Category, Tx } from "@/lib/types";
import { IconTile } from "./Icon";
import { useOpenTx } from "./TxSheet";

export function useTxLabels() {
  const { data: cats } = useCategories();
  const { data: acc } = useAccounts();
  // 맵은 데이터가 바뀔 때만 다시 만든다. 기록 줄이 수백 개여도 한 번이면 된다
  const catById = byId(cats);
  const accById = byId(acc?.accounts);
  const accName = (id: string | null) => (id ? accById.get(id)?.name ?? "" : "");
  return {
    cats,
    describe(tx: Tx) {
      if (tx.kind === "transfer") {
        return { icon: "arrow-left-right", color: "#5f6e84", title: tx.memo || `${accName(tx.to_account_id)}(으)로`, sub: `이체 · ${accName(tx.account_id)}에서` };
      }
      const c = tx.category_id ? catById.get(tx.category_id) : undefined;
      const top: Category | undefined = c?.parent_id ? catById.get(c.parent_id) : c;
      const catText = c ? (c.parent_id && top ? `${top.name} · ${c.name}` : c.name) : "카테고리 없음";
      return {
        icon: top?.icon ?? "ellipsis",
        color: top?.color ?? "#6b7688",
        title: tx.memo || c?.name || "카테고리 없음",
        sub: [catText, accName(tx.account_id)].filter(Boolean).join(" · "),
      };
    },
  };
}

/** from 을 주면 그 자산에서 본 이체의 방향(+·-)을 보여 준다 */
export function TxRow({ tx, from }: { tx: Tx; from?: string | null }) {
  const open = useOpenTx();
  const { describe } = useTxLabels();
  const d = describe(tx);
  const into = tx.kind === "transfer" && !!from && tx.to_account_id === from;
  const outOf = tx.kind === "transfer" && !!from && tx.account_id === from;
  const sign = tx.kind === "expense" || outOf ? "-" : tx.kind === "income" || into ? "+" : "";
  const tone = tx.kind === "income" || into ? " inc" : tx.kind === "expense" || outOf ? " danger" : "";
  return (
    <button type="button" className="row" onClick={() => open({ tx })}>
      <IconTile name={d.icon} color={d.color} />
      <span className="main">
        <span className="t">{d.title}</span>
        <span className="s">{d.sub}</span>
      </span>
      <span className={`amt num${tone}`} style={tx.kind === "transfer" && !tone ? { color: "var(--ink3)" } : undefined}>
        {sign}{won(tx.amount)}원
        {/* 달러로 들어온 돈은 들어온 달러를 그대로 밝힌다. 원 금액은 들어온 날 환율로 바꾼 값 */}
        <small>{tx.amount_usd == null ? hhmm(new Date(tx.occurred_at)) : `${usd(Number(tx.amount_usd))}달러 · ${hhmm(new Date(tx.occurred_at))}`}</small>
      </span>
    </button>
  );
}

/** 이체는 수입·지출 합계에 넣지 않는다. 다만 자산 하나를 볼 때는 그 자산 기준으로 센다 */
export const netOf = (txs: Tx[], from?: string | null) => txs.reduce((a, t) => {
  if (t.kind === "income") return a + t.amount;
  if (t.kind === "expense") return a - t.amount;
  if (!from) return a;
  return a + (t.to_account_id === from ? t.amount : -t.amount);
}, 0);

export function groupByDay(txs: Tx[]) {
  const map = new Map<string, Tx[]>();
  for (const t of txs) {
    const k = dateKey(new Date(t.occurred_at));
    if (!map.has(k)) map.set(k, []);
    map.get(k)!.push(t);
  }
  return [...map.entries()];
}

export function DayGroups({ txs, empty, from }: { txs: Tx[]; empty?: string; from?: string | null }) {
  if (!txs.length) return <p className="empty">{empty ?? "기록이 없어요"}</p>;
  return (
    <>
      {groupByDay(txs).map(([day, list]) => {
        const net = netOf(list, from);
        return (
          <section key={day}>
            <div className="day-head">
              <b>{dayLabel(new Date(`${day}T00:00`))}</b>
              <span className={`num${net > 0 ? " inc" : ""}`}>{net > 0 ? "+" : net < 0 ? "-" : ""}{won(Math.abs(net))}원</span>
            </div>
            <div className="card tight">
              {list.map((t) => <TxRow key={t.id} tx={t} from={from} />)}
            </div>
          </section>
        );
      })}
    </>
  );
}
