"use client";

import { useState } from "react";
import { approveInbox, rejectInbox, useAccounts, useCategories, useInbox, type InboxItem } from "@/lib/data";
import { dayLabel, won } from "@/lib/format";
import { KIND_LABEL } from "@/lib/recurring";
import { Icon, IconTile } from "../Icon";
import { Skeleton, useBusy, useToast } from "../ui";
import { BackBar } from "./Settings";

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
  const { data: items } = useInbox(tab);
  const { data: cats } = useCategories();
  const { data: acc } = useAccounts();

  return (
    <main className="page">
      <BackBar title="자동기록" href="/" />
      <div className="chips" style={{ marginBottom: 14 }}>
        {TABS.map(([v, label]) => (
          <button key={v} type="button" className={`chip${tab === v ? " on" : ""}`} onClick={() => setTab(v)}>{label}</button>
        ))}
      </div>

      {!items ? <Skeleton h={180} /> : items.length === 0 ? (
        <section className="card">
          <p className="empty" style={{ padding: "32px 8px", lineHeight: 1.7 }}>
            {tab === "pending"
              ? "확인할 것이 없어요.\n정기지출을 '확인 후'로 만들면 여기로 와요."
              : tab === "approved" ? "아직 기록한 것이 없어요." : "넘긴 것이 없어요."}
          </p>
        </section>
      ) : (
        items.map((it) => <Card key={it.id} item={it} cats={cats} acc={acc} editable={tab === "pending"} />)
      )}

      <p className="cap-s center" style={{ marginTop: 14, lineHeight: 1.6 }}>
        문자와 붙여넣기로 받는 자동기록은 다음 단계에서 열려요.
      </p>
    </main>
  );
}

function Card({ item, cats, acc, editable }: {
  item: InboxItem;
  cats: ReturnType<typeof useCategories>["data"];
  acc: ReturnType<typeof useAccounts>["data"];
  editable: boolean;
}) {
  const p = item.parsed ?? {};
  const [amount, setAmount] = useState(Number(p.amount ?? 0));
  const { run, busy } = useBusy();
  const toast = useToast();

  const c = cats?.find((x) => x.id === p.category_id);
  const top = c?.parent_id ? cats?.find((x) => x.id === c.parent_id) : c;
  const accName = (id: string | null | undefined) => (id ? acc?.accounts.find((a) => a.id === id)?.name ?? "" : "");
  const when = p.occurred_at ? new Date(p.occurred_at) : new Date(item.created_at);
  const kind = p.kind ?? "expense";
  const sign = kind === "expense" ? "-" : kind === "income" ? "+" : "";

  async function approve() {
    const ok = await run(() => approveInbox({ ...item, parsed: { ...p, amount } }), "기록하지 못했어요");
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
      {item.raw_text && <p className="raw num">{item.raw_text}</p>}

      <div className="parsed">
        <IconTile name={kind === "transfer" ? "arrow-left-right" : top?.icon ?? "repeat"} color={kind === "transfer" ? "#5f6e84" : top?.color ?? "#7a5fb0"} />
        <span className="main">
          <span className="t">{p.memo || c?.name || KIND_LABEL[kind]}</span>
          <span className="s">
            {kind === "transfer"
              ? `${accName(p.account_id)} → ${accName(p.to_account_id)}`
              : [c && (c.parent_id && top ? `${top.name} · ${c.name}` : c.name), accName(p.account_id)].filter(Boolean).join(" · ")}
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
            <button type="button" className="btn l primary" onClick={approve} disabled={busy}>맞아요, 기록할게요</button>
          </div>
          {item.source === "recurring" && <p className="cap-s" style={{ marginTop: 10 }}>금액이 달라졌으면 위 숫자를 고치고 눌러 주세요.</p>}
        </>
      )}
    </article>
  );
}
