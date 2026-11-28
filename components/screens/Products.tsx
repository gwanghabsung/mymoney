"use client";

import { useState } from "react";
import { saveAccount, saveSettings, useAccounts, useSettings, type AccountsData } from "@/lib/data";
import { dateKey, josa, onlyDigits, won } from "@/lib/format";
import {
  BASE_RATE_DEFAULT, END_WORD, GAIN_WORD, GOT_WORD, PRODUCT_LABEL, PRODUCT_TYPES, baseInterestOf, dateLabel, isRp,
  maturityLabel, productPlan, productResult,
} from "@/lib/product";
import type { ProductType } from "@/lib/types";
import { Icon, IconTile } from "../Icon";
import { Bar, Sheet, Skeleton, useBusy, useToast } from "../ui";
import { BackBar } from "./Settings";

const rate = (v: number) => `연 ${v.toFixed(2)}%`;

/** 예금·적금·채권을 얼마나 넣었고, 만기에 얼마 받고, 기준금리보다 얼마 더 벌었는지 */
export function Products() {
  const { data } = useAccounts();
  const [fixing, setFixing] = useState<AccountsData["accounts"][number] | null>(null);
  const [only, setOnly] = useState<ProductType | null>(null);
  const [openList, setOpenList] = useState(false);
  const { data: s } = useSettings();
  const base = Number(s?.base_rate_pct ?? BASE_RATE_DEFAULT);

  if (!data) return <main className="page"><BackBar title="상품 기록" href="/assets" /><Skeleton h={180} /><Skeleton h={240} /></main>;

  const productGroups = data.groups.filter((g) => g.is_product);
  const groupOf = (id: string) => productGroups.find((g) => g.id === id);
  const mine = data.accounts.filter((a) => groupOf(a.group_id));

  // 종류로 걸러 본다. 합계도 거른 것만 센다
  const kept = only ? mine.filter((a) => a.product_type === only) : mine;
  const counts = PRODUCT_TYPES.map(([t, label]) => ({ t, label, n: mine.filter((a) => a.product_type === t).length }))
    .filter((x) => x.n > 0);

  const live = kept.filter((a) => !a.closed_on && !a.hidden)
    .map((a) => ({ a, plan: productPlan(a, a.balance) }))
    .sort((x, y) => (x.a.maturity_on ?? "9999").localeCompare(y.a.maturity_on ?? "9999"));
  const done = kept.filter((a) => a.closed_on)
    .map((a) => ({ a, res: productResult(a, base) }))
    .sort((x, y) => (y.a.closed_on ?? "").localeCompare(x.a.closed_on ?? ""));

  // 매달 또박또박 나가는 돈 (적립식 상품의 월 납입액)
  const monthly = live.filter((x) => x.a.product_type === "saving")
    .map((x) => ({ a: x.a, amount: Number(x.a.monthly_amount ?? 0) }))
    .filter((x) => x.amount > 0)
    .sort((x, y) => y.amount - x.amount);
  const monthlySum = monthly.reduce((t, x) => t + x.amount, 0);

  const nowSum = live.reduce((t, x) => t + x.a.balance, 0);
  const netSum = live.reduce((t, x) => t + (x.plan?.net ?? x.a.balance), 0);
  const gainSum = live.reduce((t, x) => t + (x.plan ? x.plan.interest - x.plan.tax : 0), 0);
  const doneSum = done.reduce((t, x) => t + Number(x.a.closed_amount ?? 0), 0);
  const doneInterest = done.reduce((t, x) => t + (x.res?.interest ?? 0), 0);
  const doneEdge = done.reduce((t, x) => t + (x.res?.gain ?? 0), 0);
  const edgeKnown = done.some((x) => x.res);

  return (
    <main className="page wide">
      <BackBar title="상품 기록" href="/assets" />

      {counts.length > 1 && (
        <div className="chips wrap" style={{ marginBottom: 14 }}>
          <button type="button" className={`chip soft${only === null ? " on" : ""}`} aria-pressed={only === null}
            onClick={() => setOnly(null)}>전체 {mine.length}</button>
          {counts.map((x) => (
            <button key={x.t} type="button" className={`chip soft${only === x.t ? " on" : ""}`} aria-pressed={only === x.t}
              onClick={() => setOnly(only === x.t ? null : x.t)}>{x.label} {x.n}</button>
          ))}
        </div>
      )}

      {mine.length === 0 ? (
        <section className="card">
          <p className="empty" style={{ padding: "32px 8px", lineHeight: 1.7 }}>
            아직 상품이 없어요.<br />자산 탭에서 예금·적금·채권 그룹에 상품을 추가해 보세요.
          </p>
        </section>
      ) : kept.length === 0 ? (
        <section className="card">
          <p className="empty" style={{ padding: "32px 8px", lineHeight: 1.7 }}>
            {only ? PRODUCT_LABEL[only] : ""} 상품이 없어요.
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
                  {doneInterest > 0 && (
                    <div className="plan-row num"><span className="k">그중 이자</span><span className="v inc">+{won(doneInterest)}원</span></div>
                  )}
                  {edgeKnown && (
                    <div className="plan-row num"><span className="k">기준금리에 그냥 뒀을 때보다</span>
                      <span className={`v ${doneEdge >= 0 ? "inc" : "danger"}`}>{doneEdge >= 0 ? "+" : "-"}{won(Math.abs(doneEdge))}원</span>
                    </div>
                  )}
                </>
              )}
            </section>

            {monthlySum > 0 && (
              <section className="card">
                <p className="cap">매달 상품으로 나가는 돈</p>
                <p className="big num">{won(monthlySum)}원</p>
                <p className="cap-s" style={{ marginTop: 8, lineHeight: 1.6 }}>
                  적금 {monthly.length}개에 또박또박 넣는 돈이에요. 1년이면 {won(monthlySum * 12)}원이고요.
                </p>
                <button type="button" className="link-btn" aria-expanded={openList} onClick={() => setOpenList(!openList)}>
                  {openList ? "접기" : `상품별로 보기 (${monthly.length}개)`}
                  <Icon name={openList ? "chevron-up" : "chevron-down"} />
                </button>
                {openList && (
                  <div className="fold">
                    {monthly.map((x) => (
                      <div key={x.a.id} className="plan-row num">
                        <span className="k">{x.a.name}</span><span className="v">{won(x.amount)}원</span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

            {live.length > 0 && (
              <>
                <div className="sec-head"><h2>굴리는 중</h2><span className="cap">만기가 가까운 순서</span></div>
                {live.map(({ a, plan }) => {
                  const g = groupOf(a.group_id)!;
                  const pct = plan && plan.principal > 0 ? Math.min(100, (a.balance / plan.principal) * 100) : 0;
                  const edge = plan ? plan.interest - plan.tax - baseInterestOf(plan.exposure, base) : 0;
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
                        {a.product_type === "saving" && Number(a.monthly_amount ?? 0) > 0 && (
                          <div className="plan-row num"><span className="k">매달 넣는 돈</span>
                            <span className="v">{won(Number(a.monthly_amount))}원</span>
                          </div>
                        )}
                        {plan ? (
                          <>
                            {plan.open
                              ? <div className="plan-row num"><span className="k">산 날</span><span className="v">{dateLabel(a.started_on)} · {plan.months}개월째</span></div>
                              : <div className="plan-row num"><span className="k">만기일</span><span className="v">{dateLabel(a.maturity_on)}</span></div>}
                            <div className="plan-row num">
                              <span className="k">{plan.open ? `지금까지 붙은 ${GAIN_WORD(a.product_type)}` : `${GAIN_WORD(a.product_type)} (세금 떼고)`}</span>
                              <span className="v inc">+{won(plan.interest - plan.tax)}원</span>
                            </div>
                            <div className="plan-row num"><span className="k">기준금리 {base}%보다</span>
                              <span className={`v ${edge >= 0 ? "inc" : "danger"}`}>{edge >= 0 ? "+" : "-"}{won(Math.abs(edge))}원</span>
                            </div>
                            <div className="plan-row num" style={{ borderTop: "1px solid var(--line)", marginTop: 4, paddingTop: 10 }}>
                              <span className="k">{plan.open ? "지금 팔면 받는 돈" : "만기에 받는 돈"}</span>
                              <span className="v" style={{ fontSize: 17, fontWeight: 700 }}>{won(plan.net)}원</span>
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

            {done.length === 0 ? (
              <section className="card tight"><p className="empty">만기가 된 상품을 끝내면 여기에 쌓여요</p></section>
            ) : done.map(({ a, res }) => {
              const g = groupOf(a.group_id)!;
              return (
                <section key={a.id} className="card" style={{ padding: "16px 20px" }}>
                  <div className="ag-head">
                    <IconTile name={g.icon} color={g.color} small />
                    <span style={{ minWidth: 0 }}>
                      <span className="t" style={{ display: "block" }}>{a.name}</span>
                      <span className="s" style={{ display: "block" }}>
                        {a.product_type ? PRODUCT_LABEL[a.product_type] : g.name} · {dateLabel(a.closed_on)}
                        {res ? ` · ${res.months}개월` : ""}
                      </span>
                    </span>
                    {res
                      ? <span className={`pill ${res.realRate + 0.005 >= res.statedNet ? "inc" : "mute"} num`}>{isRp(a.product_type) ? "수익률" : "실제"} {rate(res.realRate)}</span>
                      : <span className="amt num gold">{won(Number(a.closed_amount ?? 0))}원</span>}
                  </div>

                  {res ? (
                    <div style={{ marginTop: 10 }}>
                      <div className="plan-row num"><span className="k">{isRp(a.product_type) ? "살 때 낸 돈" : "넣은 돈 모두"}</span><span className="v">{won(res.principal)}원</span></div>
                      <div className="plan-row num"><span className="k">{isRp(a.product_type) ? "매매 차익" : "실제로 받은 이자"}</span><span className="v inc">+{won(res.interest)}원</span></div>
                      <div className="plan-row num"><span className="k">{GOT_WORD(a.product_type)}</span><span className="v">{won(res.got)}원</span></div>
                      <div className="hr" style={{ margin: "12px 0 6px" }} />
                      {res.statedRate > 0 && (
                        <div className="plan-row num">
                          <span className="k">적어 둔 이율</span>
                          <span className="v">{rate(res.statedRate)}
                            {res.statedNet < res.statedRate - 0.005 ? ` (세금 떼면 ${rate(res.statedNet)})` : ""}
                          </span>
                        </div>
                      )}
                      <div className="plan-row num"><span className="k">{isRp(a.product_type) ? "연 환산 수익률" : "실제 이율"}</span><span className="v"><b>{rate(res.realRate)}</b></span></div>
                      <div className="plan-row num"><span className="k">기준금리 {base}%였다면</span><span className="v">+{won(res.baseInterest)}원</span></div>
                      <div className="plan-row num hi" style={{ borderTop: "1px solid var(--line)", marginTop: 4, paddingTop: 10 }}>
                        <span className="k">{res.gain >= 0 ? "그보다 더 번 돈" : "그보다 덜 번 돈"}</span>
                        <span className={`v ${res.gain >= 0 ? "inc" : "danger"}`} style={{ fontSize: 17, fontWeight: 700 }}>
                          {res.gain >= 0 ? "+" : "-"}{won(Math.abs(res.gain))}원
                        </span>
                      </div>
                    </div>
                  ) : (
                    <p className="cap-s" style={{ marginTop: 10, lineHeight: 1.55 }}>
                      {isRp(a.product_type) ? "매매 차익" : "실제로 받은 이자"}를 적으면 수익률과 기준금리와의 차이를 내 드려요.
                    </p>
                  )}
                  <button type="button" className="btn m soft" style={{ marginTop: 12 }} onClick={() => setFixing(a)}>
                    {res ? `${GOT_WORD(a.product_type)} 고치기` : `${isRp(a.product_type) ? "매매 차익" : "실제로 받은 이자"} 적기`}
                  </button>
                </section>
              );
            })}

            <BaseRate base={base} saved={s?.base_rate_pct != null} />
          </div>
        </div>
      )}

      <Sheet open={!!fixing} onClose={() => setFixing(null)} label="끝난 상품">
        {fixing && <ClosedForm key={fixing.id} acc={fixing} base={base} onDone={() => setFixing(null)} />}
      </Sheet>
    </main>
  );
}

/** 끝난 상품의 받은 돈·이자 고치기. 끝낸 상품은 자산 목록에서 빠지므로 여기서 고친다 */
function ClosedForm({ acc, base, onDone }: { acc: AccountsData["accounts"][number]; base: number; onDone: () => void }) {
  const [on, setOn] = useState(acc.closed_on ?? dateKey(new Date()));
  const [got, setGot] = useState(acc.closed_amount ?? 0);
  const [interest, setInterest] = useState(acc.closed_interest ?? 0);
  const { run, busy } = useBusy();
  const toast = useToast();

  const res = got > 0 && interest > 0
    ? productResult({ ...acc, closed_on: on, closed_amount: got, closed_principal: got - interest, closed_interest: interest }, base)
    : null;

  async function save() {
    if (!got) { toast(`${GOT_WORD(acc.product_type)}을 적어 주세요`); return; }
    if (interest >= got) { toast(`${josa(GAIN_WORD(acc.product_type), "이", "가")} ${GOT_WORD(acc.product_type)}보다 많아요`); return; }
    const ok = await run(() => saveAccount({
      id: acc.id, group_id: acc.group_id, name: acc.name,
      closed_on: on, closed_amount: got, closed_interest: interest, closed_principal: got - interest,
    }));
    if (ok) { toast("저장했어요"); onDone(); }
  }

  return (
    <div>
      <p className="mid">{acc.name}</p>
      <label className="lbl" htmlFor="cl-on">{END_WORD(acc.product_type)}</label>
      <input id="cl-on" className="input" type="date" value={on} onChange={(e) => setOn(e.target.value)} />
      <label className="lbl" htmlFor="cl-got">{isRp(acc.product_type) ? "판 금액" : "실제로 받은 돈"}</label>
      <input id="cl-got" className="input num" inputMode="numeric" value={got ? won(got) : ""} placeholder="0"
        onChange={(e) => setGot(Math.min(onlyDigits(e.target.value), 99_999_999_999))} />
      <label className="lbl" htmlFor="cl-int">{isRp(acc.product_type) ? "그중 매매 차익" : "그중 실제로 받은 이자"}</label>
      <input id="cl-int" className="input num" inputMode="numeric" value={interest ? won(interest) : ""} placeholder="0" autoFocus
        onChange={(e) => setInterest(Math.min(onlyDigits(e.target.value), 99_999_999_999))} />
      <p className="cap-s" style={{ marginTop: 8, lineHeight: 1.55 }}>
        세금을 뗀 뒤 손에 들어온 {josa(GAIN_WORD(acc.product_type), "이에요", "예요")}. 나머지 {won(Math.max(0, got - interest))}원을 {isRp(acc.product_type) ? "살 때 낸 돈" : "넣은 원금"}으로 봐요.
      </p>

      {res && (
        <div className="preview num">
          <div className="plan-row"><span className="k">{isRp(acc.product_type) ? "연 환산 수익률" : "실제 이율"}</span><span className="v"><b>{rate(res.realRate)}</b></span></div>
          {res.statedRate > 0 && (
            <div className="plan-row"><span className="k">적어 둔 이율</span>
              <span className="v">{rate(res.statedRate)}{res.statedNet < res.statedRate - 0.005 ? ` (세금 떼면 ${rate(res.statedNet)})` : ""}</span>
            </div>
          )}
          <div className="plan-row"><span className="k">기준금리 {base}%였다면</span><span className="v">+{won(res.baseInterest)}원</span></div>
          <div className="plan-row hi"><span className="k">{res.gain >= 0 ? "그보다 더 번 돈" : "그보다 덜 번 돈"}</span>
            <span className={`v ${res.gain >= 0 ? "inc" : "danger"}`}>{res.gain >= 0 ? "+" : "-"}{won(Math.abs(res.gain))}원</span>
          </div>
        </div>
      )}

      <button type="button" className="btn primary" style={{ marginTop: 18 }} onClick={save} disabled={busy}>저장하기</button>
    </div>
  );
}

/** 견줄 기준금리. 한국은행이 바꾸면 여기서 고친다 */
function BaseRate({ base, saved }: { base: number; saved: boolean }) {
  const [open, setOpen] = useState(false);
  const [v, setV] = useState(String(base));
  const { run, busy } = useBusy();
  const toast = useToast();

  async function save() {
    const n = Number(v);
    if (!Number.isFinite(n) || n <= 0 || n > 30) { toast("기준금리를 다시 적어 주세요"); return; }
    const ok = await run(() => saveSettings({ base_rate_pct: n }));
    if (ok) { setOpen(false); toast(`기준금리를 ${n}%로 맞췄어요`); }
  }

  return (
    <section className="card" style={{ marginTop: 16 }}>
      {!open ? (
        <>
          <div className="row" style={{ padding: 0 }}>
            <span className="main">
              <span className="t">견주는 기준금리</span>
              <span className="s" style={{ whiteSpace: "normal" }}>같은 돈을 이 금리 예금에 그냥 뒀다면 얼마였을지 견줘요</span>
            </span>
            <span className="amt num">{base}%</span>
          </div>
          <button type="button" className="btn m soft" style={{ marginTop: 12 }} onClick={() => setOpen(true)} disabled={!saved}>
            기준금리 고치기
          </button>
        </>
      ) : (
        <>
          <label className="lbl" htmlFor="base-rate">기준금리</label>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <input id="base-rate" className="input num" inputMode="decimal" style={{ flex: 1 }} value={v} autoFocus
              onChange={(e) => setV(e.target.value.replace(/[^\d.]/g, "").slice(0, 5))} />
            <span style={{ fontWeight: 600 }}>%</span>
          </div>
          <div className="duo-btn" style={{ marginTop: 12 }}>
            <button type="button" className="btn l soft" onClick={() => { setV(String(base)); setOpen(false); }}>그만두기</button>
            <button type="button" className="btn l primary" onClick={save} disabled={busy}>맞추기</button>
          </div>
        </>
      )}
      <p className="cap-s" style={{ marginTop: 12, lineHeight: 1.6 }}>
        이자는 단리로 계산해요. 은행 계산과 몇 원 다를 수 있어요.<br />
        견주는 쪽은 일반과세 15.4%를 뗀 금액이에요.
      </p>
    </section>
  );
}
