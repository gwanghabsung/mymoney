"use client";

import Link from "next/link";
import { useState } from "react";
import {
  addPastedInbox, approveInbox, rejectInbox, useAccounts, useCategories, useCategoryGuess, useInbox, type InboxItem,
} from "@/lib/data";
import { dayLabel, won } from "@/lib/format";
import { parseSms } from "@/lib/parse-sms";
import { KIND_LABEL } from "@/lib/recurring";
import { Icon, IconTile } from "../Icon";
import { useOpenTx } from "../TxSheet";
import { Sheet, Skeleton, useBusy, useToast } from "../ui";

const SOURCE_LABEL: Record<InboxItem["source"], string> = {
  recurring: "정기지출에서 왔어요",
  sms: "문자에서 가져왔어요",
  paste: "붙여 넣은 글에서 가져왔어요",
  dividend: "배당 알림에서 가져왔어요",
};
const SOURCE_ICON: Record<InboxItem["source"], string> = {
  recurring: "repeat", sms: "smartphone", paste: "clipboard-paste", dividend: "coins",
};
const TABS: [InboxItem["status"], string][] = [["pending", "확인 대기"], ["approved", "기록했어요"], ["rejected", "넘겼어요"]];

export function Inbox() {
  const [tab, setTab] = useState<InboxItem["status"]>("pending");
  const [pasting, setPasting] = useState(false);
  const { data: items } = useInbox(tab);
  const { data: cats } = useCategories();
  const { data: acc } = useAccounts();
  const { data: guess } = useCategoryGuess((items ?? []).map((i) => String(i.parsed?.memo ?? "")));

  return (
    <main className="page">
      <div className="topbar">
        <span className="back" style={{ margin: 0 }}>
          <Link href="/" aria-label="홈으로" style={{ display: "inline-flex" }}><Icon name="chevron-left" /></Link>자동기록
        </span>
        <Link className="icon-btn" href="/inbox/connect" aria-label="문자 자동기록 연결"><Icon name="link" /></Link>
      </div>

      <div className="chips" style={{ marginBottom: 14 }}>
        {TABS.map(([v, label]) => (
          <button key={v} type="button" className={`chip${tab === v ? " on" : ""}`} onClick={() => setTab(v)}>{label}</button>
        ))}
      </div>

      {!items ? <Skeleton h={180} /> : items.length === 0 ? (
        <section className="card">
          <p className="empty" style={{ padding: "32px 8px", lineHeight: 1.7, whiteSpace: "pre-line" }}>
            {tab === "pending"
              ? "확인할 것이 없어요.\n문자나 알림을 붙여 넣으면 여기로 와요."
              : tab === "approved" ? "아직 기록한 것이 없어요." : "넘긴 것이 없어요."}
          </p>
        </section>
      ) : (
        items.map((it) => (
          <Card key={it.id} item={it} cats={cats} acc={acc} editable={tab === "pending"} guessed={guess?.[String(it.parsed?.memo ?? "")] ?? null} />
        ))
      )}

      <button type="button" className="btn l tint" style={{ marginTop: 16 }} onClick={() => setPasting(true)}>
        <Icon name="clipboard-paste" />알림 붙여 넣어 추가
      </button>
      <p className="cap-s center" style={{ marginTop: 10, lineHeight: 1.6 }}>
        토스·카카오톡 알림은 길게 눌러 복사한 뒤 붙여 넣으면 읽어 드려요.<br />
        카드 문자는 <Link href="/inbox/connect" style={{ color: "var(--brand)", fontWeight: 600 }}>단축어를 연결</Link>하면 저절로 들어와요.
      </p>

      <Sheet open={pasting} onClose={() => setPasting(false)} label="알림 붙여 넣기">
        {pasting && <PasteForm onDone={() => setPasting(false)} />}
      </Sheet>
    </main>
  );
}

function Card({ item, cats, acc, editable, guessed }: {
  item: InboxItem;
  cats: ReturnType<typeof useCategories>["data"];
  acc: ReturnType<typeof useAccounts>["data"];
  editable: boolean;
  guessed: string | null;
}) {
  const p = item.parsed ?? {};
  const [amount, setAmount] = useState(Number(p.amount ?? 0));
  const { run, busy } = useBusy();
  const toast = useToast();
  const openTx = useOpenTx();

  // 정기지출은 카테고리가 정해져 있고, 문자·붙여넣기는 지난 기록에서 추측한다
  const catId = (p.category_id as string | null) ?? guessed;
  const c = cats?.find((x) => x.id === catId);
  const top = c?.parent_id ? cats?.find((x) => x.id === c.parent_id) : c;
  const accName = (id: string | null | undefined) => (id ? acc?.accounts.find((a) => a.id === id)?.name ?? "" : "");
  const when = p.occurred_at ? new Date(p.occurred_at) : new Date(item.created_at);
  const kind = p.kind ?? "expense";
  const sign = kind === "expense" ? "-" : kind === "income" ? "+" : "";
  const isGuess = !p.category_id && !!guessed;

  function fix() {
    openTx({
      draft: { kind, amount, categoryId: catId, accountId: p.account_id ?? null, memo: p.memo ?? null, occurredAt: p.occurred_at ?? null },
      onSaved: () => { rejectInbox(item.id).catch(() => {}); },
    });
  }

  async function approve() {
    if (!catId) { fix(); return; }
    const ok = await run(() => approveInbox({ ...item, parsed: { ...p, amount, category_id: catId } }), "기록하지 못했어요");
    if (ok) toast(`${won(amount)}원 ${KIND_LABEL[kind]}을 기록했어요`);
  }
  async function reject() {
    const ok = await run(() => rejectInbox(item.id), "넘기지 못했어요");
    if (ok) toast("넘겼어요");
  }

  return (
    <article className="inbox-card">
      <div className="src">
        <Icon name={SOURCE_ICON[item.source]} />{SOURCE_LABEL[item.source]}
        <span className="time">{dayLabel(when)}</span>
      </div>
      {item.raw_text && <p className="raw">{item.raw_text}</p>}

      <div className="parsed">
        <IconTile name={kind === "transfer" ? "arrow-left-right" : top?.icon ?? "receipt"} color={kind === "transfer" ? "#5f6e84" : top?.color ?? "#6b7688"} />
        <span className="main">
          <span className="t">{p.memo || c?.name || KIND_LABEL[kind]}</span>
          <span className="s">
            {c ? (c.parent_id && top ? `${top.name} · ${c.name}` : c.name) : "카테고리를 골라야 해요"}
            {isGuess && <span className="guess">추측</span>}
            {accName(p.account_id) ? ` · ${accName(p.account_id)}` : ""}
          </span>
        </span>
        {editable ? (
          <span className="amt-edit num">
            <span>{sign}</span>
            <input inputMode="numeric" aria-label="금액" value={amount ? won(amount) : ""}
              onChange={(e) => setAmount(Number(e.target.value.replace(/[^\d]/g, "")) || 0)} />
            <span>원</span>
          </span>
        ) : (
          <span className={`amt num${kind === "income" ? " inc" : ""}`}>{sign}{won(amount)}원</span>
        )}
      </div>

      {editable && (
        <>
          <div className="duo-btn" style={{ marginTop: 14 }}>
            <button type="button" className="btn l soft" onClick={reject} disabled={busy}>아니에요</button>
            <button type="button" className="btn l primary" onClick={approve} disabled={busy}>
              {catId ? "맞아요, 기록할게요" : "카테고리 골라 기록"}
            </button>
          </div>
          <button type="button" className="link-btn" onClick={fix}>고쳐서 기록할게요</button>
        </>
      )}
    </article>
  );
}

function PasteForm({ onDone }: { onDone: () => void }) {
  const [text, setText] = useState("");
  const { run, busy } = useBusy();
  const toast = useToast();
  const parsed = text.trim() ? parseSms(text) : null;

  async function save() {
    if (!parsed) { toast("금액을 못 찾았어요. 금액이 들어간 줄을 붙여 넣어 주세요"); return; }
    const ok = await run(() => addPastedInbox(text.trim().slice(0, 2000), {
      kind: parsed.kind, amount: parsed.amount, memo: parsed.merchant,
      occurred_at: parsed.occurredAt ?? new Date().toISOString(),
      card_hint: parsed.cardHint, ticker: parsed.ticker,
    }));
    if (ok) { toast("확인 대기에 넣었어요"); onDone(); }
  }

  return (
    <div>
      <p className="mid">알림 붙여 넣기</p>
      <p className="cap" style={{ marginTop: 6, lineHeight: 1.6 }}>
        토스·카카오톡 알림이나 카드 문자를 길게 눌러 복사한 뒤 그대로 붙여 넣으세요.
      </p>
      <textarea className="input paste-box" value={text} onChange={(e) => setText(e.target.value)} autoFocus
        placeholder={"예)\n[Web발신] 체크카드(1234) 승인\n12,000원 11/28 13:02 김밥천국"} aria-label="붙여 넣을 글" />

      {text.trim() && (
        parsed ? (
          <div className="preview num">
            <div className="plan-row"><span className="k">무엇</span><span className="v">{parsed.kind === "income" ? "들어온 돈" : "쓴 돈"}</span></div>
            <div className="plan-row"><span className="k">금액</span><span className="v">{won(parsed.amount)}원</span></div>
            <div className="plan-row"><span className="k">가게</span><span className="v">{parsed.merchant ?? "못 찾았어요"}</span></div>
            <div className="plan-row"><span className="k">날짜</span><span className="v">{parsed.occurredAt ? dayLabel(new Date(parsed.occurredAt)) : "오늘로 둘게요"}</span></div>
          </div>
        ) : (
          <p className="cap-s" style={{ marginTop: 12, color: "var(--danger)" }}>금액을 못 찾았어요. 금액이 들어간 줄을 함께 붙여 넣어 주세요.</p>
        )
      )}

      <button type="button" className="btn primary" style={{ marginTop: 16 }} onClick={save} disabled={busy || !parsed}>
        확인 대기에 넣기
      </button>
      <p className="cap-s center" style={{ marginTop: 10 }}>바로 기록하지 않고, 맞는지 보고 넣어요.</p>
    </div>
  );
}
