"use client";

import { useState } from "react";
import { useAccountTx, useAccounts } from "@/lib/data";
import { won } from "@/lib/format";
import { PRODUCT_LABEL, dateLabel, isRp, maturityLabel, productPlan } from "@/lib/product";
import { DayGroups, netOf } from "../TxList";
import { useOpenTx } from "../TxSheet";
import { Bar, Sheet, Skeleton } from "../ui";
import { Icon, IconTile } from "../Icon";
import { AccountForm } from "./Assets";
import { BackBar } from "./Settings";

/** 자산 하나: 지금 얼마 들어 있고, 여기서 오간 기록이 무엇인지. 고치기는 여기서 연다 */
export function AccountDetail({ id }: { id: string }) {
  const { data } = useAccounts();
  const { data: txs } = useAccountTx(id);
  const [editing, setEditing] = useState(false);
  const open = useOpenTx();

  if (!data) return <main className="page"><BackBar title="자산" href="/assets" /><Skeleton h={160} /><Skeleton h={240} /></main>;

  const acc = data.accounts.find((a) => a.id === id);
  const group = acc ? data.groups.find((g) => g.id === acc.group_id) : undefined;
  if (!acc || !group) {
    return (
      <main className="page">
        <BackBar title="자산" href="/assets" />
        <section className="card"><p className="empty" style={{ padding: "32px 8px" }}>없는 자산이에요</p></section>
      </main>
    );
  }

  const debt = group.kind === "debt";
  const shown = debt ? -acc.balance : acc.balance;
  const plan = group.is_product ? productPlan(acc, acc.balance) : null;
  const pct = plan && plan.principal > 0 ? Math.min(100, (acc.balance / plan.principal) * 100) : 0;
  const moved = netOf(txs ?? [], id);

  return (
    <main className="page wide">
      <BackBar title={acc.name} href="/assets" right={
        <button type="button" className="icon-btn" aria-label="고치기" onClick={() => setEditing(true)}><Icon name="pencil" /></button>
      } />

      <div className="cols lean">
        <div className="col">
          <section className="card">
            <div className="ag-head" style={{ marginBottom: 14 }}>
              <IconTile name={group.icon} color={group.color} small />
              <span style={{ minWidth: 0 }}>
                <span className="t" style={{ display: "block", fontSize: 15 }}>{group.name}</span>
                {acc.memo && <span className="s" style={{ display: "block" }}>{acc.memo}</span>}
              </span>
            </div>
            <p className="cap">{debt ? "남은 빚" : acc.product_type === "saving" ? "지금 모인 돈" : "지금 들어 있는 돈"}</p>
            <p className={`big num${shown < 0 ? " danger" : ""}`}>{won(shown)}원</p>

            {plan && acc.product_type === "saving" && (
              <div style={{ marginTop: 14 }}>
                <Bar pct={pct} thin />
                <p className="cap-s num" style={{ marginTop: 6 }}>{won(acc.balance)} / {won(plan.principal)}원 넣었어요</p>
              </div>
            )}

            {plan && (
              <>
                <div className="hr" style={{ margin: "16px 0 6px" }} />
                <div className="plan-row num"><span className="k">상품</span>
                  <span className="v">{acc.product_type ? PRODUCT_LABEL[acc.product_type] : group.name}{acc.rate_pct ? ` · 연 ${acc.rate_pct}%` : ""}</span>
                </div>
                {plan.open
                  ? <div className="plan-row num"><span className="k">산 날</span><span className="v">{dateLabel(acc.started_on)} · {plan.months}개월째</span></div>
                  : <div className="plan-row num"><span className="k">만기일</span><span className="v">{dateLabel(acc.maturity_on)} · {maturityLabel(plan)}</span></div>}
                <div className="plan-row num"><span className="k">{plan.open ? "지금 팔면 받는 돈" : "만기에 받는 돈"}</span>
                  <span className="v"><b>{won(plan.net)}원</b></span>
                </div>
              </>
            )}

            {!plan && (
              <p className="cap-s num" style={{ marginTop: 10, lineHeight: 1.6 }}>
                {txs?.length
                  ? <>최근 기록 {txs.length}건으로 {moved >= 0 ? "들어온" : "나간"} 돈 {won(Math.abs(moved))}원</>
                  : "아직 여기서 오간 기록이 없어요"}
                {acc.active === false && " · 기록할 때 뒤로 미뤄 둔 통장이에요"}
              </p>
            )}

            <div style={{ display: "flex", gap: 8, marginTop: 16 }}>
              <button type="button" className="btn l soft" style={{ flex: 1 }} onClick={() => setEditing(true)}>
                <Icon name="pencil" />고치기
              </button>
              <button type="button" className="btn l primary" style={{ flex: 1 }} onClick={() => open({ draft: { accountId: acc.id } })}>
                <Icon name="plus" />여기서 기록
              </button>
            </div>
          </section>

          {isRp(acc.product_type) && (
            <p className="cap-s center" style={{ lineHeight: 1.6 }}>
              판 금액은 상품 기록에서 적어요.
            </p>
          )}
        </div>

        <div className="col">
          <div className="sec-head">
            <h2>여기서 오간 기록</h2>
            {!!txs?.length && <span className="cap num">{txs.length}건</span>}
          </div>
          {!txs ? <Skeleton h={240} /> : (
            <div className="list-only">
              <DayGroups txs={txs} from={acc.id} empty="아직 이 자산으로 적어 둔 기록이 없어요" />
            </div>
          )}
        </div>
      </div>

      <Sheet open={editing} onClose={() => setEditing(false)} label="자산 고치기">
        {editing && (
          <AccountForm key={acc.id} groups={data.groups} groupId={acc.group_id} acc={acc} onDone={() => setEditing(false)} />
        )}
      </Sheet>
    </main>
  );
}
