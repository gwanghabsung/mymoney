"use client";

import Link from "next/link";
import { useState } from "react";
import { saveAccount, saveGroup, useAccounts, useHoldings, useSettings, type AccountsData } from "@/lib/data";
import { dateKey, josa, onlyDigits, won } from "@/lib/format";
import {
  BASE_RATE_DEFAULT, END_WORD, FINISH_WORD, GAIN_WORD, GOT_WORD, PRODUCT_LABEL, PRODUCT_TYPES, TAX_NORMAL,
  isRp, maturityLabel, productPlan, productResult,
} from "@/lib/product";
import { USD_KRW_DEFAULT, holdingStat } from "@/lib/stock";
import type { AssetGroup, ProductType } from "@/lib/types";
import { Icon, IconTile, PICKABLE_COLORS, PICKABLE_ICONS } from "../Icon";
import { Seg, Sheet, Skeleton, Switch, useBusy, useToast } from "../ui";

type Acc = AccountsData["accounts"][number];
type Editing = { type: "account"; groupId: string; acc?: Acc } | { type: "group"; group?: AssetGroup } | null;

/** 부채 계좌는 잔액을 마이너스로 저장한다. 화면에는 "남은 빚"을 +로 보여 준다. */
const owed = (balance: number) => -balance;
/** 끝낸 상품은 그룹 목록에서 빼고 상품 기록에만 남긴다 */
export const isLive = (a: Acc) => !a.hidden && !a.closed_on;

export function Assets() {
  const { data } = useAccounts();
  const { data: holdings } = useHoldings();
  const { data: settings } = useSettings();
  const [editing, setEditing] = useState<Editing>(null);

  if (!data) return <main className="page"><div className="topbar"><h1>자산</h1></div><Skeleton h={180} /><Skeleton h={240} /></main>;

  const visible = data.accounts.filter(isLive);
  const usdRate = Number(settings?.usd_krw ?? USD_KRW_DEFAULT);
  /** 그 그룹에 적어 둔 종목 개수와 평가금액 */
  const stocksOf = (g: AssetGroup) => {
    const mine = (holdings ?? []).filter((h) => !h.hidden && h.group_id === g.id);
    return { n: mine.length, value: mine.reduce((t, h) => t + holdingStat(h, 0, usdRate).value, 0) };
  };
  const sumOf = (g: AssetGroup) => visible.filter((a) => a.group_id === g.id).reduce((s, a) => s + a.balance, 0);
  /** 그룹에 든 돈 = 계좌 잔액 + 종목 평가금액 */
  const valueOf = (g: AssetGroup) => sumOf(g) + (g.is_stock ? stocksOf(g).value : 0);
  const assetGroups = data.groups.filter((g) => g.kind !== "debt");
  const debtGroups = data.groups.filter((g) => g.kind === "debt");
  const assetTotal = assetGroups.reduce((s, g) => s + valueOf(g), 0);
  const debtTotal = debtGroups.reduce((s, g) => s + owed(sumOf(g)), 0);
  const net = assetTotal - debtTotal;
  const shares = assetGroups.map((g) => ({ g, v: valueOf(g) })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v);
  const positive = shares.reduce((s, x) => s + x.v, 0) || 1;
  const hasProducts = data.groups.some((g) => g.is_product);
  const hasStocks = data.groups.some((g) => g.is_stock);

  return (
    <main className="page wide">
      <div className="topbar">
        <h1>자산</h1>
        <button type="button" className="icon-btn" aria-label="새 그룹 만들기" onClick={() => setEditing({ type: "group" })}><Icon name="folder-plus" /></button>
      </div>
      <section className="card">
        <p className="cap">순자산</p>
        <p className={`big num${net < 0 ? " danger" : ""}`}>{won(net)}원</p>
        {debtTotal > 0 && (
          <p className="cap num" style={{ marginTop: 8 }}>
            자산 <b style={{ fontWeight: 600, color: "var(--ink)" }}>{won(assetTotal)}원</b>
            <span style={{ margin: "0 6px", color: "var(--ink3)" }}>-</span>
            빚 <b className="danger" style={{ fontWeight: 600 }}>{won(debtTotal)}원</b>
          </p>
        )}
        {shares.length > 0 && (
          <>
            <div className="stack">{shares.map(({ g, v }) => <i key={g.id} style={{ flex: `${v} 0 0`, background: g.color }} />)}</div>
            <div className="legend-row num">
              {shares.map(({ g, v }) => {
                const p = (v / positive) * 100;
                return <span key={g.id}><i style={{ background: g.color }} />{g.name} {p < 1 ? p.toFixed(1) : Math.round(p)}%</span>;
              })}
            </div>
          </>
        )}
      </section>

      {hasProducts && (
        <Link href="/assets/products" className="notice">
          <IconTile name="receipt" color="#c2703d" small />
          <span style={{ flex: 1 }}>
            <span style={{ display: "block", fontSize: 15, fontWeight: 600 }}>상품 기록</span>
            <span style={{ display: "block", fontSize: 13, color: "var(--ink2)", marginTop: 2 }}>만기에 얼마 받고, 기준금리보다 얼마 더 벌었는지</span>
          </span>
          <Icon name="chevron-right" className="chev" />
        </Link>
      )}

      {hasStocks && (
        <Link href="/assets/stocks" className="notice">
          <IconTile name="trending-up" color="#3f6b8a" small />
          <span style={{ flex: 1 }}>
            <span style={{ display: "block", fontSize: 15, fontWeight: 600 }}>주식 기록</span>
            <span style={{ display: "block", fontSize: 13, color: "var(--ink2)", marginTop: 2 }}>종목별로 몇 주 있고, 배당까지 더해 얼마 벌었는지</span>
          </span>
          <Icon name="chevron-right" className="chev" />
        </Link>
      )}

      <div className="groups">
        {data.groups.map((g) => {
          const debt = g.kind === "debt";
          const all = data.accounts.filter((a) => a.group_id === g.id && !a.closed_on);
          const live = all.filter((a) => a.active !== false || a.hidden);
          const idle = all.filter((a) => a.active === false && !a.hidden);
          const sum = debt ? owed(sumOf(g)) : valueOf(g);
          const row = (a: Acc) => {
            const shown = debt ? owed(a.balance) : a.balance;
            const warn = debt ? shown > 0 : shown < 0;
            const plan = g.is_product ? productPlan(a, a.balance) : null;
            const sub = [
              a.hidden && "숨김",
              a.product_type && PRODUCT_LABEL[a.product_type],
              a.rate_pct ? `연 ${a.rate_pct}%` : null,
              plan && maturityLabel(plan),
              !g.is_product && a.memo,
            ].filter(Boolean).join(" · ");
            return (
              <button key={a.id} type="button" className="ag-item" style={a.hidden ? { opacity: .45 } : undefined} onClick={() => setEditing({ type: "account", groupId: g.id, acc: a })}>
                <span className="main">
                  <span className="t" style={{ display: "block" }}>{a.name}</span>
                  {sub && <span className="s" style={{ display: "block" }}>{sub}</span>}
                </span>
                <span className={`v num${warn ? " danger" : ""}`}>
                  {won(shown)}원
                  {plan && <small>{plan.open ? "지금 팔면" : "만기"} {won(plan.net)}원</small>}
                </span>
              </button>
            );
          };
          return (
            <section key={g.id} className="card" style={{ padding: "16px 20px" }}>
              <button type="button" className="ag-head" style={{ width: "100%", textAlign: "left" }} onClick={() => setEditing({ type: "group", group: g })}>
                <IconTile name={g.icon} color={g.color} small />
                <span>
                  <span className="t" style={{ display: "block" }}>{g.name}</span>
                  <span className="s" style={{ display: "block" }}>
                    {g.is_stock && all.filter(isLive).length === 0
                      ? `종목 ${stocksOf(g).n}개`
                      : `${debt ? "빚 · " : g.is_product ? "상품 " : ""}${all.filter(isLive).length}개${g.is_stock ? ` · 종목 ${stocksOf(g).n}개` : ""}`}
                  </span>
                </span>
                <span className={`amt num${debt && sum > 0 ? " danger" : ""}`}>{won(sum)}원</span>
              </button>
              {live.map(row)}
              {g.is_stock && (() => {
                const st = stocksOf(g);
                return (
                  <Link href="/assets/stocks" className="ag-item">
                    <span className="main">
                      <span className="t" style={{ display: "block" }}>{st.n > 0 ? `종목 ${st.n}개` : "종목 적기"}</span>
                      <span className="s" style={{ display: "block" }}>
                        {st.n > 0 ? `평가 ${won(st.value)}원 · 수익률 보기` : "몇 주 있는지 적으면 수익률을 내 드려요"}
                      </span>
                    </span>
                    <Icon name="chevron-right" className="chev" />
                  </Link>
                );
              })()}
              {idle.length > 0 && (
                <>
                  <p className="ag-sub">안 쓰는 것 {idle.length}개</p>
                  <div style={{ opacity: .6 }}>{idle.map(row)}</div>
                </>
              )}
              <button type="button" className="ag-add" onClick={() => setEditing({ type: "account", groupId: g.id })}>
                <Icon name="plus" />{g.is_product ? `${g.name} 상품 추가` : `${g.name} 추가`}
              </button>
            </section>
          );
        })}
      </div>

      <div className="narrow-center">
        <button type="button" className="btn l soft" onClick={() => setEditing({ type: "group" })}><Icon name="folder-plus" />새 그룹 만들기</button>
        <p className="cap-s center" style={{ marginTop: 10, lineHeight: 1.6 }}>
          연금, 코인처럼 이름을 직접 정할 수 있어요. 그룹도 자산도 개수 제한이 없어요.<br />
          빚은 &apos;부채&apos;로, 예적금·채권은 &apos;상품&apos;으로 고르면 돼요.
        </p>
      </div>

      <Sheet open={!!editing} onClose={() => setEditing(null)} label="자산">
        {editing?.type === "account" && <AccountForm key={editing.acc?.id ?? `new-${editing.groupId}`} groups={data.groups} groupId={editing.groupId} acc={editing.acc} onDone={() => setEditing(null)} />}
        {editing?.type === "group" && <GroupForm key={editing.group?.id ?? "new"} group={editing.group} count={data.groups.length} onDone={() => setEditing(null)} />}
      </Sheet>
    </main>
  );
}

function AccountForm({ groups, groupId, acc, onDone }: { groups: AssetGroup[]; groupId: string; acc?: Acc; onDone: () => void }) {
  const [gid, setGid] = useState(groupId);
  const group = groups.find((g) => g.id === gid);
  const debt = group?.kind === "debt";
  const product = !!group?.is_product;

  const [name, setName] = useState(acc?.name ?? "");
  const [memo, setMemo] = useState(acc?.memo ?? "");
  const [amount, setAmount] = useState(acc ? Math.abs(acc.balance) : 0);
  const [active, setActive] = useState(acc?.active !== false);
  const [hidden, setHidden] = useState(acc?.hidden ?? false);

  const guessType = (name: string): ProductType =>
    /rp|알피/i.test(name) ? "rp" : name === "채권" ? "bond" : name === "예금" ? "deposit" : "saving";
  const [ptype, setPtype] = useState<ProductType>(acc?.product_type ?? guessType(group?.name ?? ""));
  // RP 임의형은 만기일이 없다
  const [openEnded, setOpenEnded] = useState(acc?.open_ended ?? false);
  const [rate, setRate] = useState(acc?.rate_pct != null ? String(acc.rate_pct) : "");
  const [startedOn, setStartedOn] = useState(acc?.started_on ?? dateKey(new Date()));
  const [maturityOn, setMaturityOn] = useState(acc?.maturity_on ?? "");
  const [monthly, setMonthly] = useState(acc?.monthly_amount ?? 0);
  const [taxFree, setTaxFree] = useState(Number(acc?.tax_pct ?? TAX_NORMAL) === 0);

  const [closing, setClosing] = useState(false);
  const [closedOn, setClosedOn] = useState(acc?.closed_on ?? dateKey(new Date()));
  const [closedAmount, setClosedAmount] = useState(acc?.closed_amount ?? 0);
  const [closedInterest, setClosedInterest] = useState(acc?.closed_interest ?? 0);
  const { data: settings } = useSettings();
  const baseRate = Number(settings?.base_rate_pct ?? BASE_RATE_DEFAULT);

  const { run, busy } = useBusy();
  const toast = useToast();
  const gName = group?.name ?? "자산";

  const openNow = isRp(ptype) && openEnded;
  const plan = product
    ? productPlan(
        {
          product_type: ptype, rate_pct: Number(rate) || null, started_on: startedOn,
          maturity_on: maturityOn || null, monthly_amount: monthly || null,
          open_ended: openNow, tax_pct: taxFree ? 0 : TAX_NORMAL,
        },
        amount,
      )
    : null;

  async function save() {
    if (!name.trim()) { toast("이름을 적어 주세요"); return; }
    // 잔액을 고치면 지난 기록은 그대로 두고 시작 금액만 맞춘다
    const target = debt ? -amount : amount;
    const opening = acc ? acc.opening_balance + (target - acc.balance) : target;
    const ok = await run(() => saveAccount({
      id: acc?.id, group_id: gid, name: name.trim(), memo: memo.trim() || null, opening_balance: opening, hidden,
      active: product ? true : active,
      ...(product
        ? {
            product_type: ptype, rate_pct: Number(rate) || null, started_on: startedOn || null,
            maturity_on: openNow ? null : maturityOn || null,
            monthly_amount: ptype === "saving" ? monthly || null : null,
            open_ended: openNow, tax_pct: taxFree ? 0 : TAX_NORMAL,
          }
        : { product_type: null, rate_pct: null, maturity_on: null, monthly_amount: null, open_ended: false }),
    }));
    if (ok) { toast(acc ? "저장했어요" : `${josa(name.trim(), "을", "를")} 추가했어요`); onDone(); }
  }

  // 끝낼 때 적은 값으로 실제 이율과 기준금리와의 차이를 미리 보여 준다
  const result = closedAmount > 0 && closedInterest > 0
    ? productResult(
        {
          product_type: ptype, rate_pct: Number(rate) || null, started_on: startedOn,
          maturity_on: openNow ? null : maturityOn || null,
          monthly_amount: ptype === "saving" ? monthly || null : null, open_ended: openNow, tax_pct: taxFree ? 0 : TAX_NORMAL,
          closed_on: closedOn, closed_amount: closedAmount, closed_principal: closedAmount - closedInterest, closed_interest: closedInterest,
        },
        baseRate,
      )
    : null;

  async function finish() {
    if (!closedAmount) { toast(isRp(ptype) ? "판 금액을 적어 주세요" : "받은 돈을 적어 주세요"); return; }
    if (closedInterest >= closedAmount) { toast(`${josa(GAIN_WORD(ptype), "이", "가")} ${GOT_WORD(ptype)}보다 많아요`); return; }
    const ok = await run(() => saveAccount({
      id: acc!.id, group_id: gid, name: name.trim(), closed_on: closedOn, closed_amount: closedAmount,
      closed_interest: closedInterest, closed_principal: closedAmount - closedInterest, hidden: true,
    }));
    if (ok) { toast("상품 기록에 남겼어요"); onDone(); }
  }

  return (
    <div>
      <p className="mid">{acc ? `${acc.name} 고치기` : debt ? "빚 추가" : product ? `${gName} 상품 추가` : "자산 추가"}</p>
      <p className="lbl">어느 그룹에 넣을까요?</p>
      <div className="chips wrap">
        {groups.map((g) => (
          <button key={g.id} type="button" className={`chip soft${g.id === gid ? " on" : ""}`} onClick={() => setGid(g.id)}>
            {g.name}{g.kind === "debt" ? " (빚)" : ""}
          </button>
        ))}
      </div>

      <label className="lbl" htmlFor="acc-name">이름</label>
      <input id="acc-name" className="input" value={name} maxLength={20} onChange={(e) => setName(e.target.value)}
        placeholder={debt ? "예: 학자금 대출" : product ? "예: OO은행 청년적금" : "예: 생활비 통장"} autoFocus={!acc} />

      {product && (
        <>
          <p className="lbl">어떤 상품인가요?</p>
          <Seg value={ptype} onChange={setPtype} options={PRODUCT_TYPES} />
          {isRp(ptype) && (
            <>
              <p className="lbl">어떤 RP 인가요?</p>
              <Seg value={openEnded ? "open" : "term"} onChange={(v) => setOpenEnded(v === "open")}
                options={[["open", "임의형"], ["term", "만기형"]]} />
              <p className="cap-s" style={{ marginTop: 8, lineHeight: 1.55 }}>
                {openEnded
                  ? "만기가 없어요. 아무 때나 팔 수 있고, 맡긴 날 수만큼 붙어요."
                  : "만기일이 정해져 있어요. 그날까지 두면 약속한 이율을 받아요."}
              </p>
            </>
          )}
        </>
      )}

      <label className="lbl" htmlFor="acc-bal">
        {debt ? "지금 남은 빚" : product ? (ptype === "saving" ? "지금까지 모인 돈" : "넣은 돈") : "지금 들어 있는 돈"}
      </label>
      <input id="acc-bal" className="input num" inputMode="numeric" value={amount ? won(amount) : ""} placeholder="0"
        onChange={(e) => setAmount(Math.min(onlyDigits(e.target.value), 99_999_999_999))} />
      {debt && <p className="cap-s" style={{ marginTop: 8, lineHeight: 1.55 }}>통장에서 이 계좌로 이체를 기록하면 갚은 만큼 빚이 줄어요.</p>}

      {product && (
        <>
          {ptype === "saving" && (
            <>
              <label className="lbl" htmlFor="acc-monthly">매달 넣는 돈</label>
              <input id="acc-monthly" className="input num" inputMode="numeric" value={monthly ? won(monthly) : ""} placeholder="0"
                onChange={(e) => setMonthly(Math.min(onlyDigits(e.target.value), 99_999_999))} />
            </>
          )}
          {openNow ? (
            <>
              <label className="lbl" htmlFor="acc-start">산 날</label>
              <input id="acc-start" className="input" type="date" value={startedOn} onChange={(e) => setStartedOn(e.target.value)} />
            </>
          ) : (
            <div className="kv-2">
              <div>
                <label className="lbl" htmlFor="acc-start">{isRp(ptype) ? "산 날" : "가입일"}</label>
                <input id="acc-start" className="input" type="date" value={startedOn} onChange={(e) => setStartedOn(e.target.value)} />
              </div>
              <div>
                <label className="lbl" htmlFor="acc-maturity">만기일</label>
                <input id="acc-maturity" className="input" type="date" value={maturityOn} onChange={(e) => setMaturityOn(e.target.value)} />
              </div>
            </div>
          )}
          <label className="lbl" htmlFor="acc-rate">연 이율</label>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <input id="acc-rate" className="input num" inputMode="decimal" style={{ flex: 1 }} value={rate} placeholder="3.5"
              onChange={(e) => setRate(e.target.value.replace(/[^\d.]/g, "").slice(0, 6))} />
            <span style={{ fontWeight: 600 }}>%</span>
          </div>
          <p className="lbl">세금</p>
          <Seg value={taxFree ? "free" : "normal"} onChange={(v) => setTaxFree(v === "free")}
            options={[["normal", `일반 ${TAX_NORMAL}%`], ["free", "비과세"]]} />

          {plan ? (
            <div className="preview num">
              <div className="plan-row"><span className="k">{plan.open ? "맡긴 기간" : "기간"}</span>
                <span className="v">{plan.open ? `${plan.months}개월째` : `${plan.months}개월 · ${maturityLabel(plan)}`}</span>
              </div>
              <div className="plan-row"><span className="k">넣는 돈 모두</span><span className="v">{won(plan.principal)}원</span></div>
              <div className="plan-row"><span className="k">{plan.open ? `지금까지 붙은 ${GAIN_WORD(ptype)}` : GAIN_WORD(ptype)}</span><span className="v inc">+{won(plan.interest)}원</span></div>
              <div className="plan-row"><span className="k">세금</span><span className="v danger">-{won(plan.tax)}원</span></div>
              <div className="plan-row hi" style={{ borderTop: "1px solid var(--line)", marginTop: 4, paddingTop: 10 }}>
                <span className="k">{plan.open ? "지금 팔면 받는 돈" : "만기에 받는 돈"}</span><span className="v">{won(plan.net)}원</span>
              </div>
            </div>
          ) : (
            <p className="cap-s" style={{ marginTop: 12, lineHeight: 1.55 }}>
              {openNow ? "산 날과 연 이율을 적으면 지금까지 붙은 돈을 계산해 드려요." : "만기일과 연 이율을 적으면 만기에 받을 돈을 계산해 드려요."}
            </p>
          )}
        </>
      )}

      {!product && !debt && (
        <>
          <p className="lbl">지금 쓰나요?</p>
          <Seg value={active ? "on" : "off"} onChange={(v) => setActive(v === "on")} options={[["on", "사용 중"], ["off", "안 씀"]]} />
          <p className="cap-s" style={{ marginTop: 8, lineHeight: 1.55 }}>
            {active ? "기록할 때 결제수단에 먼저 나와요." : "잔액은 순자산에 그대로 있고, 기록할 때만 뒤로 빠져요."}
          </p>
        </>
      )}

      <label className="lbl" htmlFor="acc-memo">메모 <span style={{ color: "var(--ink3)" }}>(안 적어도 돼요)</span></label>
      <input id="acc-memo" className="input" value={memo} maxLength={40} onChange={(e) => setMemo(e.target.value)}
        placeholder={debt ? "예: 2029년 3월까지" : product ? "예: 비대면 가입 우대 0.3%" : "예: 체크카드 연결"} />

      {acc && !product && (
        <div className="row" style={{ paddingTop: 16 }}>
          <span className="main"><span className="t" style={{ fontSize: 15 }}>숨기기</span><span className="s">해지했을 때. 순자산에서도 빼요</span></span>
          <Switch on={hidden} onChange={setHidden} label="숨기기" />
        </div>
      )}

      <button type="button" className="btn primary" style={{ marginTop: 18 }} onClick={save} disabled={busy}>
        {acc ? "저장하기" : `${gName} 추가하기`}
      </button>

      {acc && product && (
        <div style={{ marginTop: 14 }}>
          {!closing ? (
            <button type="button" className="btn l soft"
              onClick={() => {
                setClosing(true);
                setClosedAmount(acc.closed_amount ?? (plan ? Math.round(plan.net) : amount));
                setClosedInterest(acc.closed_interest ?? (plan ? Math.round(plan.interest - plan.tax) : 0));
              }}>
              {FINISH_WORD(ptype)}
            </button>
          ) : (
            <div className="preview">
              <p className="cap" style={{ fontWeight: 600, color: "var(--ink)" }}>{isRp(ptype) ? "판 것으로 남겨요" : "끝낸 상품으로 남겨요"}</p>
              <label className="lbl" htmlFor="acc-closed-on">{END_WORD(ptype)}</label>
              <input id="acc-closed-on" className="input" type="date" value={closedOn} onChange={(e) => setClosedOn(e.target.value)} style={{ background: "var(--surface)" }} />
              <label className="lbl" htmlFor="acc-closed-amt">{isRp(ptype) ? "판 금액" : "실제로 받은 돈"}</label>
              <input id="acc-closed-amt" className="input num" inputMode="numeric" value={closedAmount ? won(closedAmount) : ""} placeholder="0"
                style={{ background: "var(--surface)" }}
                onChange={(e) => setClosedAmount(Math.min(onlyDigits(e.target.value), 99_999_999_999))} />
              <label className="lbl" htmlFor="acc-closed-int">{isRp(ptype) ? "그중 매매 차익" : "그중 실제로 받은 이자"}</label>
              <input id="acc-closed-int" className="input num" inputMode="numeric" value={closedInterest ? won(closedInterest) : ""} placeholder="0"
                style={{ background: "var(--surface)" }}
                onChange={(e) => setClosedInterest(Math.min(onlyDigits(e.target.value), 99_999_999_999))} />
              <p className="cap-s" style={{ marginTop: 8, lineHeight: 1.55 }}>
                세금을 뗀 뒤 손에 들어온 {josa(GAIN_WORD(ptype), "이에요", "예요")}. 나머지 {won(Math.max(0, closedAmount - closedInterest))}원을 {isRp(ptype) ? "살 때 낸 돈" : "넣은 원금"}으로 봐요.
              </p>

              {result && (
                <div className="preview num" style={{ background: "var(--surface)" }}>
                  <div className="plan-row"><span className="k">{isRp(ptype) ? "연 환산 수익률" : "실제 이율"}</span><span className="v"><b>연 {result.realRate.toFixed(2)}%</b></span></div>
                  {result.statedRate > 0 && (
                    <div className="plan-row"><span className="k">적어 둔 이율</span>
                      <span className="v">연 {result.statedRate}%
                        {result.statedNet < result.statedRate - 0.005 ? ` (세금 떼면 연 ${result.statedNet.toFixed(2)}%)` : ""}
                      </span>
                    </div>
                  )}
                  <div className="plan-row"><span className="k">기준금리 {baseRate}%였다면</span><span className="v">+{won(result.baseInterest)}원</span></div>
                  <div className="plan-row hi"><span className="k">{result.gain >= 0 ? "그보다 더 번 돈" : "그보다 덜 번 돈"}</span>
                    <span className={`v ${result.gain >= 0 ? "inc" : "danger"}`}>{result.gain >= 0 ? "+" : "-"}{won(Math.abs(result.gain))}원</span>
                  </div>
                </div>
              )}

              <p className="cap-s" style={{ marginTop: 10, lineHeight: 1.55 }}>
                {isRp(ptype) ? "판 돈" : "받은 돈"}을 통장으로 옮긴 이체를 먼저 기록한 뒤 눌러 주세요. 이 상품은 목록에서 빠지고 상품 기록에 남아요.
              </p>
              <div className="duo-btn" style={{ marginTop: 12 }}>
                <button type="button" className="btn l soft" onClick={() => setClosing(false)}>그만두기</button>
                <button type="button" className="btn l primary" onClick={finish} disabled={busy}>{isRp(ptype) ? "판 것으로 남기기" : "끝낸 것으로 남기기"}</button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function GroupForm({ group, count, onDone }: { group?: AssetGroup; count: number; onDone: () => void }) {
  const [name, setName] = useState(group?.name ?? "");
  const [kind, setKind] = useState<"asset" | "debt">(group?.kind ?? "asset");
  const [mode, setMode] = useState<"plain" | "product" | "stock">(group?.is_stock ? "stock" : group?.is_product ? "product" : "plain");
  const [icon, setIcon] = useState(group?.icon ?? "wallet");
  const [color, setColor] = useState(group?.color ?? PICKABLE_COLORS[1]);
  const { run, busy } = useBusy();
  const toast = useToast();

  async function save() {
    if (!name.trim()) { toast("이름을 적어 주세요"); return; }
    const ok = await run(() => saveGroup({
      id: group?.id, name: name.trim(), kind, icon, color,
      is_product: kind === "asset" && mode === "product",
      is_stock: kind === "asset" && mode === "stock",
      ...(group ? {} : { sort: count + 1 }),
    }));
    if (ok) { toast(group ? "저장했어요" : `${name.trim()} 그룹을 만들었어요`); onDone(); }
  }

  return (
    <div>
      <p className="mid">{group ? `${group.name} 그룹 고치기` : "새 그룹"}</p>
      <p className="lbl">무엇인가요?</p>
      <Seg value={kind} onChange={setKind} options={[["asset", "자산"], ["debt", "부채"]]} />
      <p className="cap-s" style={{ marginTop: 8 }}>
        {kind === "asset" ? "통장, 적금, 주식처럼 가진 돈이에요." : "대출, 할부처럼 갚아야 할 돈이에요. 순자산에서 빼요."}
      </p>
      <label className="lbl" htmlFor="grp-name">이름</label>
      <input id="grp-name" className="input" value={name} maxLength={12} onChange={(e) => setName(e.target.value)} placeholder={kind === "asset" ? "예: 연금" : "예: 대출"} autoFocus={!group} />
      {kind === "asset" && (
        <>
          <p className="lbl">어떻게 기록할까요?</p>
          <Seg value={mode} onChange={setMode} options={[["plain", "금액만"], ["product", "상품"], ["stock", "종목"]]} />
          <p className="cap-s" style={{ marginTop: 8, lineHeight: 1.6 }}>
            {mode === "plain" ? "통장, 현금처럼 들어 있는 돈만 적어요."
              : mode === "product" ? "예금·적금·채권처럼 이율과 만기를 적고, 만기에 받을 돈과 실제 이율을 계산해요."
              : "주식·ETF처럼 종목별로 몇 주 있는지 적고, 배당까지 더해 수익률을 계산해요."}
          </p>
        </>
      )}
      <p className="lbl">아이콘</p>
      <div className="icon-pick">
        {PICKABLE_ICONS.map((n) => (
          <button key={n} type="button" className={n === icon ? "on" : ""} onClick={() => setIcon(n)} aria-label={n} aria-pressed={n === icon}>
            <IconTile name={n} color={color} />
          </button>
        ))}
      </div>
      <p className="lbl">색</p>
      <div className="colors">
        {PICKABLE_COLORS.map((col) => (
          <button key={col} type="button" className={col === color ? "on" : ""} style={{ background: col }} onClick={() => setColor(col)} aria-label={`색 ${col}`} aria-pressed={col === color} />
        ))}
      </div>
      <button type="button" className="btn primary" style={{ marginTop: 18 }} onClick={save} disabled={busy}>
        {group ? "저장하기" : "그룹 만들기"}
      </button>
    </div>
  );
}
