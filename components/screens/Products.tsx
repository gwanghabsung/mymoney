"use client";

import { useAccounts } from "@/lib/data";
import { won } from "@/lib/format";
import { PRODUCT_LABEL, dateLabel, maturityLabel, productPlan } from "@/lib/product";
import { IconTile } from "../Icon";
import { Bar, Skeleton } from "../ui";
import { BackBar } from "./Settings";

/** 예금·적금·채권을 얼마나 넣었고 만기에 얼마 받는지 모아 보는 곳 */
export function Products() {
  const { data } = useAccounts();
  if (!data) return <main className="page"><BackBar title="상품 기록" href="/assets" /><Skeleton h={180} /><Skeleton h={240} /></main>;

  const productGroups = data.groups.filter((g) => g.is_product);
  const groupOf = (id: string) => productGroups.find((g) => g.id === id);
  const mine = data.accounts.filter((a) => groupOf(a.group_id));

  const live = mine.filter((a) => !a.closed_on && !a.hidden)
    .map((a) => ({ a, plan: productPlan(a, a.balance) }))
    .sort((x, y) => (x.a.maturity_on ?? "9999").localeCompare(y.a.maturity_on ?? "9999"));
  const done = mine.filter((a) => a.closed_on)
    .sort((x, y) => (y.closed_on ?? "").localeCompare(x.closed_on ?? ""));

  const nowSum = live.reduce((s, x) => s + x.a.balance, 0);
  const netSum = live.reduce((s, x) => s + (x.plan?.net ?? x.a.balance), 0);
  const gainSum = live.reduce((s, x) => s + (x.plan ? x.plan.interest - x.plan.tax : 0), 0);
  const doneSum = done.reduce((s, a) => s + Number(a.closed_amount ?? 0), 0);

  return (
    <main className="page wide">
      <BackBar title="상품 기록" href="/assets" />

      {mine.length === 0 ? (
        <section className="card">
          <p className="empty" style={{ padding: "32px 8px", lineHeight: 1.7 }}>
            아직 상품이 없어요.<br />자산 탭에서 예금·적금·채권 그룹에 상품을 추가해 보세요.
          </p>
        </section>
      ) : (
        <div className="cols lean">
          <div className="col">
            <section className="card">
              <p className="cap">지금 굴리는 상품 {live.length}개</p>
              <p className="big num">{won(nowSum)}원</p>
              {gainSum > 0 && (
                <p className="cap num" style={{ marginTop: 8 }}>
                  만기에 <b style={{ fontWeight: 600, color: "var(--ink)" }}>{won(netSum)}원</b>
                  <span className="inc" style={{ fontWeight: 600, marginLeft: 6 }}>이자 +{won(gainSum)}원</span>
                </p>
              )}
              {done.length > 0 && (
                <>
                  <div className="hr" />
                  <div className="plan-row num"><span className="k">지금까지 끝낸 상품</span><span className="v">{done.length}개</span></div>
                  <div className="plan-row num"><span className="k">그때 받은 돈 모두</span><span className="v gold">{won(doneSum)}원</span></div>
                </>
              )}
            </section>

            {live.length > 0 && (
              <>
                <div className="sec-head"><h2>굴리는 중</h2><span className="cap">만기가 가까운 순서</span></div>
                {live.map(({ a, plan }) => {
                  const g = groupOf(a.group_id)!;
                  const pct = plan && plan.principal > 0 ? Math.min(100, (a.balance / plan.principal) * 100) : 0;
                  return (
                    <section key={a.id} className="card" style={{ padding: "16px 20px" }}>
                      <div className="ag-head">
                        <IconTile name={g.icon} color={g.color} small />
                        <span style={{ minWidth: 0 }}>
                          <span className="t" style={{ display: "block" }}>{a.name}</span>
                          <span className="s" style={{ display: "block" }}>
                            {a.product_type ? PRODUCT_LABEL[a.product_type] : g.name}
                            {a.rate_pct ? ` · 연 ${a.rate_pct}%` : ""}
                            {Number(a.tax_pct) === 0 ? " · 비과세" : ""}
                          </span>
                        </span>
                        {plan && <span className={`pill ${plan.overdue ? "danger" : "mute"} num`}>{maturityLabel(plan)}</span>}
                      </div>

                      {a.product_type === "saving" && plan && (
                        <div style={{ marginTop: 14 }}>
                          <Bar pct={pct} thin />
                          <p className="cap-s num" style={{ marginTop: 6 }}>{won(a.balance)} / {won(plan.principal)}원 넣었어요</p>
                        </div>
                      )}

                      <div style={{ marginTop: 10 }}>
                        <div className="plan-row num"><span className="k">지금 모인 돈</span><span className="v">{won(a.balance)}원</span></div>
                        {plan ? (
                          <>
                            <div className="plan-row num"><span className="k">만기일</span><span className="v">{dateLabel(a.maturity_on)}</span></div>
                            <div className="plan-row num"><span className="k">이자 (세금 떼고)</span><span className="v inc">+{won(plan.interest - plan.tax)}원</span></div>
                            <div className="plan-row num" style={{ borderTop: "1px solid var(--line)", marginTop: 4, paddingTop: 10 }}>
                              <span className="k">만기에 받는 돈</span><span className="v" style={{ fontSize: 17, fontWeight: 700 }}>{won(plan.net)}원</span>
                            </div>
                          </>
                        ) : (
                          <p className="cap-s" style={{ marginTop: 6 }}>만기일과 이율을 적으면 받을 돈을 계산해 드려요.</p>
                        )}
                      </div>
                      {a.memo && <p className="cap-s" style={{ marginTop: 10 }}>{a.memo}</p>}
                    </section>
                  );
                })}
              </>
            )}
          </div>

          <div className="col">
            <div className="sec-head"><h2>끝난 상품</h2>{done.length > 0 && <span className="cap num">{done.length}개 · {won(doneSum)}원</span>}</div>
            <section className="card tight">
              {done.length ? done.map((a) => {
                const g = groupOf(a.group_id)!;
                return (
                  <div key={a.id} className="row">
                    <IconTile name={g.icon} color={g.color} />
                    <span className="main">
                      <span className="t">{a.name}</span>
                      <span className="s">
                        {a.product_type ? PRODUCT_LABEL[a.product_type] : g.name}
                        {a.rate_pct ? ` · 연 ${a.rate_pct}%` : ""} · {dateLabel(a.closed_on)}
                      </span>
                    </span>
                    <span className="amt num gold">{won(Number(a.closed_amount ?? 0))}원</span>
                  </div>
                );
              }) : <p className="empty">만기가 된 상품을 끝내면 여기에 쌓여요</p>}
            </section>
            <p className="cap-s center" style={{ marginTop: 12, lineHeight: 1.6 }}>
              이자는 단리로 계산해요. 은행 계산과 몇 원 다를 수 있어요.
            </p>
          </div>
        </div>
      )}
    </main>
  );
}
