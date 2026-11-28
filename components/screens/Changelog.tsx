"use client";

import { useState } from "react";
import { CHANGELOG } from "@/lib/changelog";
import { Icon } from "../Icon";
import { BackBar } from "./Settings";

const FIRST = 5;

const label = (date: string) => {
  const [y, m, d] = date.split("-").map(Number);
  return `${y}년 ${m}월 ${d}일`;
};

export function Changelog() {
  const [all, setAll] = useState(false);
  const shown = all ? CHANGELOG : CHANGELOG.slice(0, FIRST);

  return (
    <main className="page">
      <BackBar title="업데이트 기록" href="/settings" />
      <p className="cap" style={{ margin: "0 4px 14px", lineHeight: 1.6 }}>새 기능이 생길 때마다 여기에 쌓여요. 맨 위가 가장 최근이에요.</p>
      {shown.map((r, i) => (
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

      {CHANGELOG.length > FIRST && (
        <button type="button" className="btn l soft" style={{ marginTop: 4 }} onClick={() => setAll(!all)} aria-expanded={all}>
          {all ? "최근 것만 보기" : `전체 보기 (${CHANGELOG.length}개)`}
          <Icon name={all ? "chevron-up" : "chevron-down"} />
        </button>
      )}
    </main>
  );
}
