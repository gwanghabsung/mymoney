"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  deleteTx, saveTx, spendableAccounts, useAccounts, useCategories, useDividendGoal, useHoldings, useMemoHints,
  useSettings,
} from "@/lib/data";
import { dividendCats } from "@/lib/dividend";
import { dateKey, hhmm, onlyDigits, readKorean, won } from "@/lib/format";
import type { Holding, Kind, Tx } from "@/lib/types";
import { USD_KRW_DEFAULT } from "@/lib/stock";
import { Icon, IconTile } from "./Icon";
import { Seg, Sheet, useBusy, useToast } from "./ui";

/** draft: 자동기록에서 읽어 낸 값을 미리 채워 열 때. onSaved: 저장된 뒤 할 일 */
export type TxDraft = {
  kind?: Kind; amount?: number; categoryId?: string | null; accountId?: string | null;
  memo?: string | null; occurredAt?: string | null;
};
type OpenArgs = { tx?: Tx; kind?: Kind; date?: Date; draft?: TxDraft; onSaved?: () => void };
const Ctx = createContext<(a?: OpenArgs) => void>(() => {});
/** 어디서든 입력 시트 열기: openTx() / openTx({ tx }) / openTx({ date }) */
export const useOpenTx = () => useContext(Ctx);

export function TxSheetProvider({ children }: { children: React.ReactNode }) {
  const [args, setArgs] = useState<OpenArgs | null>(null);
  const [nonce, setNonce] = useState(0);
  const open = useCallback((a: OpenArgs = {}) => { setArgs(a); setNonce((n) => n + 1); }, []);
  const close = useCallback(() => setArgs(null), []);
  return (
    <Ctx.Provider value={open}>
      {children}
      <Sheet open={!!args} onClose={close} label={args?.tx ? "기록 고치기" : "기록하기"}>
        {args && <TxForm key={nonce} args={args} onDone={close} />}
      </Sheet>
    </Ctx.Provider>
  );
}

const KIND_LABEL: Record<Kind, string> = { expense: "지출", income: "수입", transfer: "이체" };
const lastAccountKey = (k: Kind) => `last-account-${k}`;
const readLast = (k: Kind) => { try { return localStorage.getItem(lastAccountKey(k)); } catch { return null; } };
const writeLast = (k: Kind, id: string) => { try { localStorage.setItem(lastAccountKey(k), id); } catch { /* 저장 못 해도 괜찮음 */ } };

/** 글자를 칠 때마다 찾지 않게 조금 기다린다 */
function useDebounced(value: string, ms = 250) {
  const [out, setOut] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setOut(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return out;
}

function TxForm({ args, onDone }: { args: OpenArgs; onDone: () => void }) {
  const { data: cats } = useCategories();
  const { data: acc } = useAccounts();
  const { data: goal } = useDividendGoal();
  const { data: holdings } = useHoldings();
  const { data: settings } = useSettings();
  const router = useRouter();
  const toast = useToast();
  const { busy, run } = useBusy();
  const tx = args.tx;
  const draft = args.draft;
  const when = tx ? new Date(tx.occurred_at) : draft?.occurredAt ? new Date(draft.occurredAt) : (args.date ?? new Date());

  const initialCat = useMemo(() => {
    const id = tx?.category_id ?? draft?.categoryId ?? null;
    if (!id || !cats) return { top: null as string | null, sub: null as string | null };
    const c = cats.find((x) => x.id === id);
    if (!c) return { top: null, sub: null };
    return c.parent_id ? { top: c.parent_id, sub: c.id } : { top: c.id, sub: null };
  }, [tx, draft, cats]);

  const [kind, setKind] = useState<Kind>(tx?.kind ?? draft?.kind ?? args.kind ?? "expense");
  const [amount, setAmount] = useState(tx?.amount ?? draft?.amount ?? 0);
  const [top, setTop] = useState<string | null>(null);
  const [sub, setSub] = useState<string | null>(null);
  const [catTouched, setCatTouched] = useState(false);
  const [date, setDate] = useState(dateKey(when));
  const [account, setAccount] = useState<string | null>(tx?.account_id ?? draft?.accountId ?? null);
  const [toAccount, setToAccount] = useState<string | null>(tx?.to_account_id ?? null);
  const [memo, setMemo] = useState(tx?.memo ?? draft?.memo ?? "");
  const [holding, setHolding] = useState<string | null>(tx?.holding_id ?? null);
  // 전에 적어 둔 메모에서 골라 준다 ("닭" 만 쳐도 "닭가슴살")
  const { data: hints } = useMemoHints(useDebounced(memo), kind);
  // 달러로 들어온 배당은 달러로 적어 두고, 원 금액도 그날 환율로 같이 넣는다
  const [usdOn, setUsdOn] = useState(tx?.amount_usd != null);
  const [usdText, setUsdText] = useState(tx?.amount_usd == null ? "" : String(tx.amount_usd));
  const rate = Number(settings?.usd_krw ?? USD_KRW_DEFAULT);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // 카테고리를 아직 안 건드렸으면 고치려는 기록의 카테고리를 보여 준다
  const topId = catTouched ? top : (top ?? initialCat.top);
  const subId = catTouched ? sub : (sub ?? initialCat.sub);

  // 숨긴 것과 끝낸 상품은 빼고, 안 쓰는 통장은 뒤로 미룬다
  const selectable = (acc?.accounts ?? []).filter((a) => (!a.hidden && !a.closed_on) || a.id === account || a.id === toAccount);
  // 예·적금·채권·RP 와 증권 계좌로는 돈을 쓸 수 없다 (옮기기만 된다). 지출에서는 뺀다
  const payable = kind === "expense" ? spendableAccounts(acc, selectable, account) : selectable;
  const inUse = payable.filter((a) => a.active !== false);
  const preferred = inUse.length ? inUse : payable;
  const fallbackAccount = readLast(kind) ?? preferred[0]?.id ?? null;
  const accountId = account ?? (payable.some((a) => a.id === fallbackAccount) ? fallbackAccount : preferred[0]?.id ?? null);
  const toAccountId = toAccount ?? preferred.find((a) => a.id !== accountId)?.id ?? null;

  // 배당금으로 적을 때는 어느 종목에서 받았는지 고른다 (안 고르면 티커·메모로 짐작)
  const { ids: divIds } = dividendCats(cats, goal);
  const pickHolding = kind === "income" && !!topId && divIds.includes(topId);
  const hList = (holdings ?? []).filter((h) => !h.hidden || h.id === holding);

  const catKind = kind === "income" ? "income" : "expense";
  const tops = (cats ?? []).filter((c) => c.kind === catKind && !c.parent_id && (!c.hidden || c.id === topId));
  const subs = (cats ?? []).filter((c) => c.parent_id === topId && (!c.hidden || c.id === subId));
  const topCat = tops.find((c) => c.id === topId);

  const usdMode = pickHolding && usdOn;
  const usdNum = Number(usdText) || 0;
  const ready = amount > 0 && (kind === "transfer" ? !!accountId && !!toAccountId && accountId !== toAccountId : !!topId);

  function changeKind(k: Kind) {
    setKind(k);
    setTop(null); setSub(null); setCatTouched(true);
    setAccount(null);
    setHolding(null);
    setUsdOn(false); setUsdText("");
  }

  async function save() {
    if (!ready) {
      toast(amount <= 0 ? "금액을 적어 주세요" : kind === "transfer" ? "보내는 계좌와 받는 계좌를 골라 주세요" : "카테고리를 골라 주세요");
      return;
    }
    const time = tx ? hhmm(new Date(tx.occurred_at)) : hhmm(new Date());
    const ok = await run(async () => {
      await saveTx({
        id: tx?.id,
        kind,
        amount,
        occurred_at: new Date(`${date}T${time}`).toISOString(),
        category_id: kind === "transfer" ? null : (subId ?? topId),
        account_id: accountId,
        to_account_id: kind === "transfer" ? toAccountId : null,
        memo: memo.trim() || null,
        holding_id: pickHolding ? holding : null,
        // 달러로 들어온 돈은 달러 금액을 그대로 남긴다. amount(원) 은 이 환율로 바꾼 값
        amount_usd: usdMode && usdNum > 0 ? usdNum : null,
      });
    });
    if (!ok) return;
    if (accountId) writeLast(kind, accountId);
    args.onSaved?.();
    toast(tx
      ? "고쳤어요"
      : `${usdMode ? `${usdNum.toFixed(2)}달러` : `${won(amount)}원`} ${KIND_LABEL[kind]}${kind === "transfer" ? "를" : "을"} 기록했어요`);
    onDone();
  }

  async function remove() {
    if (!tx) return;
    if (!confirmDelete) { setConfirmDelete(true); return; }
    const ok = await run(() => deleteTx(tx.id), "지우지 못했어요. 다시 해 주세요.");
    if (ok) { toast("지웠어요"); onDone(); }
  }

  const amountText = usdMode ? usdText : amount ? won(amount) : "";
  const question = kind === "expense" ? "얼마를 썼나요?" : kind === "income" ? "얼마가 들어왔나요?" : "얼마를 옮겼나요?";

  /** 달러로 치면 환율로 바꿔 원으로 저장한다 */
  function typeUsd(v: string) {
    const clean = v.replace(/[^\d.]/g, "").slice(0, 12);
    setUsdText(clean);
    setAmount(Math.min(Math.round((Number(clean) || 0) * rate), 9_999_999_999));
  }
  function toUsd(on: boolean) {
    setUsdOn(on);
    if (on) setUsdText(amount ? (amount / rate).toFixed(2) : "");
  }

  return (
    <div>
      <Seg value={kind} onChange={changeKind} options={[["expense", "지출"], ["income", "수입"], ["transfer", "이체"]]} />

      <label className="amount-q" htmlFor="amount" style={{ display: "block" }}>{question}</label>
      <div className="amount-row num">
        <span className="amount-wrap">
          <span className="mirror" aria-hidden>{amountText || "0"}</span>
          <input
            id="amount" className="amount-input num" inputMode={usdMode ? "decimal" : "numeric"} autoComplete="off"
            placeholder="0" size={1} value={amountText} autoFocus={!tx}
            onChange={(e) => (usdMode
              ? typeUsd(e.target.value)
              : setAmount(Math.min(onlyDigits(e.target.value), 9_999_999_999)))}
          />
        </span>
        <span>{usdMode ? "달러" : "원"}</span>
      </div>
      <p className="amount-sub num">
        {usdMode
          // 고치려고 열었으면 그 기록에 든 환율을 보여 준다. 새로 적는 중이면 지금 환율과 같다
          ? (amount > 0 && usdNum > 0 ? `${won(amount)}원 · 환율 ${won(amount / usdNum)}원` : `환율 ${won(rate)}원으로 바꿔 적어요`)
          : readKorean(amount)}
      </p>
      {pickHolding && (
        <div style={{ margin: "4px 0 2px" }}>
          <Seg value={usdOn ? "usd" : "krw"} onChange={(v) => toUsd(v === "usd")}
            options={[["krw", "원으로"], ["usd", "달러로"]]} />
        </div>
      )}

      {kind !== "transfer" && (
        <>
          <div className="cat-grid">
            {tops.map((c) => (
              <button key={c.id} type="button" className={`cat-cell${c.id === topId ? " on" : ""}`}
                onClick={() => { setTop(c.id); setSub(null); setCatTouched(true); }}>
                <IconTile name={c.icon} color={c.color} small />
                <span>{c.name}</span>
              </button>
            ))}
            <button type="button" className="cat-cell" onClick={() => { onDone(); router.push("/settings/categories"); }}>
              <IconTile name="plus" color="#5f6e84" small />
              <span>새로</span>
            </button>
          </div>
          {topCat && subs.length > 0 && (
            <div className="sub-box">
              <p className="sub-q">{topCat.name} 안에서 더 나눌까요? <span>안 골라도 돼요</span></p>
              <div className="sub-chips">
                {subs.map((s) => (
                  <button key={s.id} type="button" className={`chip${s.id === subId ? " on" : ""}`}
                    onClick={() => { setTop(topId); setSub(s.id === subId ? null : s.id); setCatTouched(true); }}>
                    {s.name}
                  </button>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {pickHolding && (
        <>
          <div className="kv">
            <label className="k" htmlFor="tx-holding">어느 종목</label>
            <span className="v">
              <select id="tx-holding" value={holding ?? ""} onChange={(e) => setHolding(e.target.value || null)}>
                <option value="">{hList.length ? "안 골랐어요" : "주식 기록에 종목을 먼저 적어 주세요"}</option>
                <HoldingOptions list={hList} />
              </select>
              <Icon name="chevron-down" className="chev" />
            </span>
          </div>
          {!holding && (
            <p className="cap-s" style={{ margin: "-2px 4px 10px", lineHeight: 1.55 }}>
              {hList.length
                ? "고르면 그 종목의 배당으로 바로 세요. 안 고르면 티커나 메모로 짐작해요."
                : <>주식 기록에서 종목을 적으면 여기서 고를 수 있어요.{" "}
                  <button type="button" className="link-in" onClick={() => { onDone(); router.push("/assets/stocks"); }}>주식 기록 열기</button></>}
            </p>
          )}
        </>
      )}

      <div className="kv">
        <label className="k" htmlFor="tx-date">날짜</label>
        <span className="v"><input id="tx-date" type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} /></span>
      </div>
      <AccountRow id="tx-acc" label={kind === "transfer" ? "보내는 곳" : kind === "income" ? "들어온 곳" : "결제수단"} value={accountId} onChange={setAccount} list={payable} acc={acc} />
      {kind === "transfer" && <AccountRow id="tx-to" label="받는 곳" value={toAccountId} onChange={setToAccount} list={selectable} acc={acc} />}
      <div className="kv" style={{ marginBottom: hints?.length ? 0 : 16 }}>
        <label className="k" htmlFor="tx-memo">메모</label>
        <span className="v" style={{ flex: 1 }}>
          <input id="tx-memo" type="text" placeholder="가게 이름 같은 것" value={memo} maxLength={60} autoComplete="off"
            onChange={(e) => setMemo(e.target.value)} />
        </span>
      </div>
      {!!hints?.length && (
        <div className="chips wrap memo-hint">
          {hints.map((h) => (
            <button key={h.memo} type="button" className="chip soft" onClick={() => setMemo(h.memo)}>
              {h.memo}
            </button>
          ))}
        </div>
      )}

      {tx ? (
        <div className="duo-btn">
          <button type="button" className="btn danger" onClick={remove} disabled={busy}>
            <Icon name="trash-2" />{confirmDelete ? "정말 지울게요" : "지우기"}
          </button>
          <button type="button" className="btn primary" onClick={save}>고친 내용 저장하기</button>
        </div>
      ) : (
        <button type="button" className="btn primary num" onClick={save} aria-disabled={!ready} style={ready ? undefined : { opacity: .38 }}>
          {amount ? `${won(amount)}원 ${KIND_LABEL[kind]} 기록하기` : `${KIND_LABEL[kind]} 기록하기`}
        </button>
      )}
    </div>
  );
}

/** 배당주로 표시한 종목을 먼저 보여 준다 */
function HoldingOptions({ list }: { list: Holding[] }) {
  const div = list.filter((h) => h.is_dividend);
  const rest = list.filter((h) => !h.is_dividend);
  const label = (h: Holding) => `${h.name}${h.ticker ? ` · ${h.ticker}` : ""}`;
  if (!div.length || !rest.length) {
    return <>{list.map((h) => <option key={h.id} value={h.id}>{label(h)}</option>)}</>;
  }
  return (
    <>
      <optgroup label="배당주">{div.map((h) => <option key={h.id} value={h.id}>{label(h)}</option>)}</optgroup>
      <optgroup label="그 밖의 종목">{rest.map((h) => <option key={h.id} value={h.id}>{label(h)}</option>)}</optgroup>
    </>
  );
}

function AccountRow({ id, label, value, onChange, list, acc }: {
  id: string; label: string; value: string | null; onChange: (v: string) => void;
  list: NonNullable<ReturnType<typeof useAccounts>["data"]>["accounts"]; acc: ReturnType<typeof useAccounts>["data"];
}) {
  return (
    <div className="kv">
      <label className="k" htmlFor={id}>{label}</label>
      <span className="v">
        <select id={id} value={value ?? ""} onChange={(e) => onChange(e.target.value)}>
          {!list.length && <option value="">자산 탭에서 계좌를 만들어 주세요</option>}
          {acc?.groups.map((g) => {
            const rows = list.filter((a) => a.group_id === g.id)
              .sort((x, y) => Number(x.active === false) - Number(y.active === false) || x.sort - y.sort);
            if (!rows.length) return null;
            return (
              <optgroup key={g.id} label={g.name}>
                {rows.map((a) => <option key={a.id} value={a.id}>{a.name}{a.active === false ? " (안 씀)" : ""}</option>)}
              </optgroup>
            );
          })}
        </select>
        <Icon name="chevron-down" className="chev" />
      </span>
    </div>
  );
}
