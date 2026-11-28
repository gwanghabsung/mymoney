"use client";

import { useState } from "react";
import { newWebhookToken, saveSettings, useSettings } from "@/lib/data";
import { Icon, IconTile } from "../Icon";
import { Skeleton, Switch, useBusy, useToast } from "../ui";
import { BackBar } from "./Settings";

const STEPS: [string, string][] = [
  ["단축어 앱 > 자동화 > 새로운 자동화", "맨 아래 '메시지'를 골라요"],
  ["'메시지에 포함'에 승인 을 적어요", "배당 문자도 받으려면 '입금'도 자동화를 하나 더 만들어요"],
  ["'즉시 실행'을 켜요", "물어보지 않고 바로 보내요"],
  ["동작에서 'URL 내용 가져오기'를 고르고 아래 주소를 넣어요", "방식 POST, 본문 JSON, 키 text 에 '메시지 내용' 변수를 넣어요"],
];

export function Connect() {
  const { data: s } = useSettings();
  const [copied, setCopied] = useState(false);
  const [resetting, setResetting] = useState(false);
  const { run, busy } = useBusy();
  const toast = useToast();

  if (!s) return <main className="page"><BackBar title="문자 자동기록 연결" href="/inbox" /><Skeleton h={200} /></main>;

  const url = `${typeof window === "undefined" ? "" : window.location.origin}/api/inbox/sms?token=${s.webhook_token}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast("주소를 복사했어요");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast("복사하지 못했어요. 주소를 길게 눌러 복사해 주세요");
    }
  }

  async function reset() {
    if (!resetting) { setResetting(true); return; }
    const ok = await run(async () => { await newWebhookToken(); }, "바꾸지 못했어요");
    if (ok) { setResetting(false); toast("새 주소를 만들었어요. 단축어에도 다시 넣어 주세요"); }
  }

  return (
    <main className="page">
      <BackBar title="문자 자동기록 연결" href="/inbox" />
      <p className="mid" style={{ fontSize: 22, lineHeight: 1.4, margin: "8px 4px 6px" }}>
        카드 문자가 오면<br />자동으로 확인 대기에 넣어요
      </p>
      <p className="cap" style={{ margin: "0 4px 20px", lineHeight: 1.6 }}>
        아이폰 단축어를 한 번만 만들면 돼요. 모두 4단계, 3분쯤 걸려요.
      </p>

      <section className="card">
        {STEPS.map(([t, sub], i) => (
          <div key={t} className="row" style={{ alignItems: "flex-start", ...(i ? { borderTop: "1px solid var(--line)" } : {}) }}>
            <span className="pill mute num" style={{ width: 28, justifyContent: "center", flex: "none" }}>{i + 1}</span>
            <div className="main">
              <p className="t" style={{ whiteSpace: "normal", fontSize: 15 }}>{t}</p>
              <p className="s" style={{ whiteSpace: "normal" }}>{sub}</p>
            </div>
          </div>
        ))}
      </section>

      <div className="sec-head"><h2>내 주소</h2></div>
      <section className="card">
        <p className="token-url">{url}</p>
        <button type="button" className="btn l primary" style={{ marginTop: 12 }} onClick={copy}>
          <Icon name={copied ? "check" : "clipboard-paste"} />{copied ? "복사했어요" : "주소 복사하기"}
        </button>
        <p className="cap-s" style={{ marginTop: 10, lineHeight: 1.55 }}>
          이 주소를 아는 사람은 내 가계부에 확인 대기를 넣을 수 있어요. 단축어 말고 다른 곳에는 넣지 마세요.
        </p>
        <button type="button" className="btn m soft" style={{ marginTop: 12 }} onClick={reset} disabled={busy}>
          {resetting ? "정말 새로 만들게요" : "주소 새로 만들기"}
        </button>
        {resetting && <p className="cap-s" style={{ marginTop: 8, color: "var(--danger)" }}>지금 단축어는 더 이상 안 통해요. 새 주소를 다시 넣어야 해요.</p>}
      </section>

      <section className="card">
        <div className="row" style={{ padding: "4px 0" }}>
          <IconTile name="bell-ring" color="#4d7fa8" small />
          <span className="main">
            <span className="t">들어오면 알림 보내기</span>
            <span className="s" style={{ whiteSpace: "normal" }}>문자가 들어와 확인 대기에 쌓이면 알려 드려요</span>
          </span>
          <Switch on={!!s.inbox_alert} label="자동기록 알림"
            onChange={(v) => saveSettings({ inbox_alert: v }).catch(() => toast("저장하지 못했어요"))} />
        </div>
      </section>

      <section className="card" style={{ background: "var(--warn-soft)", boxShadow: "none" }}>
        <p style={{ fontSize: 14, fontWeight: 700, color: "var(--warn)" }}>미리 알아 두면 좋아요</p>
        <p className="cap" style={{ marginTop: 6, lineHeight: 1.6 }}>
          아이폰은 토스·카카오톡 앱 알림을 다른 앱에 넘겨 주지 않아요. 그래서 <b>문자만</b> 자동으로 받을 수 있어요.
          카드사·은행·증권사 앱에서 알림 받는 방법을 &apos;문자&apos;로 바꿔 주세요.
          토스·카톡 알림은 길게 눌러 복사한 뒤 <b>붙여 넣어 추가</b>를 쓰면 돼요.
        </p>
      </section>
    </main>
  );
}
