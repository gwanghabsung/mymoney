"use client";

import { CHANGELOG } from "@/lib/changelog";
import { BackBar } from "./Settings";

const label = (date: string) => {
  const [y, m, d] = date.split("-").map(Number);
  return `${y}년 ${m}월 ${d}일`;
};

export function Changelog() {
  return (
    <main className="page">
      <BackBar title="업데이트 기록" href="/settings" />
      <p className="cap" style={{ margin: "0 4px 14px", lineHeight: 1.6 }}>새 기능이 생길 때마다 여기에 쌓여요. 맨 위가 가장 최근이에요.</p>
      {CHANGELOG.map((r, i) => (
        <section key={`${r.date}-${i}`} className="card">
          <div className="log-head">
            <span className="pill mute num">{label(r.date)}</span>
            {i === 0 && <span className="pill brand">새로 나온 것</span>}
          </div>
          <p className="mid" style={{ fontSize: 17, marginTop: 10 }}>{r.title}</p>
          <ul className="log-list">
            {r.items.map((it) => <li key={it}>{it}</li>)}
          </ul>
        </section>
      ))}
    </main>
  );
}
