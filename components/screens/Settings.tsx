"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useBudgets, useCategories, useRecurring } from "@/lib/data";
import { monthKey, monthLabel, won } from "@/lib/format";
import { sb } from "@/lib/supabase";
import { CHANGELOG } from "@/lib/changelog";
import { applyTheme, readTheme, type Theme } from "@/lib/theme";
import { Icon, IconTile } from "../Icon";
import { Seg } from "../ui";
import { NotifySettings } from "./NotifySettings";

export function BackBar({ title, href, right }: { title: string; href?: string; right?: React.ReactNode }) {
  const router = useRouter();
  return (
    <div className="topbar">
      <button type="button" className="back" onClick={() => (href ? router.push(href) : router.back())}>
        <Icon name="chevron-left" />{title}
      </button>
      {right}
    </div>
  );
}

export function Settings() {
  const month = monthKey(new Date());
  const { data: budgets } = useBudgets(month);
  const { data: cats } = useCategories();
  const { data: recurring } = useRecurring();
  const total = (budgets ?? []).reduce((a, b) => a + b.amount, 0);
  const tops = (cats ?? []).filter((c) => !c.parent_id && !c.hidden);
  const exp = tops.filter((c) => c.kind === "expense").length;
  const inc = tops.filter((c) => c.kind === "income").length;

  return (
    <main className="page">
      <BackBar title="설정" href="/" />
      <p className="set-title">나</p>
      <div className="set">
        <Link className="row" href="/me">
          <IconTile name="user" color="#1e3a64" small />
          <span className="main"><span className="t">마이페이지</span><span className="s">닉네임 · 목표 금액 · 저축 비율</span></span>
          <Icon name="chevron-right" className="chev" />
        </Link>
      </div>
      <p className="set-title">기록</p>
      <div className="set">
        <Link className="row" href="/settings/budget">
          <IconTile name="target" color="#1e3a64" small />
          <span className="main"><span className="t">예산</span></span>
          <span className="v num">{total ? `${monthLabel(month)} ${won(total)}원` : "아직 없어요"}</span>
          <Icon name="chevron-right" className="chev" />
        </Link>
        <Link className="row" href="/settings/categories">
          <IconTile name="shapes" color="#3f8f6a" small />
          <span className="main"><span className="t">카테고리</span></span>
          <span className="v">지출 {exp} · 수입 {inc}</span>
          <Icon name="chevron-right" className="chev" />
        </Link>
        <Link className="row" href="/settings/recurring">
          <IconTile name="repeat" color="#7a5fb0" small />
          <span className="main"><span className="t">정기지출</span></span>
          <span className="v num">{recurring ? `${recurring.filter((r) => r.active).length}개` : ""}</span>
          <Icon name="chevron-right" className="chev" />
        </Link>
      </div>
      <NotifySettings />
      <p className="set-title">화면</p>
      <div className="set">
        <ThemeRow />
      </div>
      <p className="set-title">앱</p>
      <div className="set">
        <Link className="row" href="/settings/changelog">
          <IconTile name="sparkles" color="#9a6a12" small />
          <span className="main"><span className="t">업데이트 기록</span><span className="s">{CHANGELOG[0].title}</span></span>
          <span className="v num">{CHANGELOG[0].date.replaceAll("-", ".")}</span>
          <Icon name="chevron-right" className="chev" />
        </Link>
      </div>
      <p className="set-title">계정</p>
      <div className="set">
        <button type="button" className="row" onClick={() => sb().auth.signOut()}>
          <IconTile name="log-out" color="#5f6e84" small />
          <span className="main"><span className="t">로그아웃</span></span>
        </button>
      </div>
    </main>
  );
}

/** 밝게/어둡게. 기기마다 따로 기억한다. */
function ThemeRow() {
  // 저장된 값은 기기에만 있다. 이 화면은 브라우저에서만 그려서 바로 읽어도 된다
  const [theme, setTheme] = useState<Theme>(readTheme);
  return (
    <div className="row" style={{ display: "block", padding: "14px 0" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 12 }}>
        <IconTile name="moon-star" color="#4d7fa8" small />
        <span className="main"><span className="t">밝게 · 어둡게</span><span className="s">이 기기에서만 바뀌어요</span></span>
      </div>
      <Seg
        value={theme}
        onChange={(t) => { setTheme(t); applyTheme(t); }}
        options={[["system", "기기 설정"], ["light", "밝게"], ["dark", "어둡게"]]}
      />
    </div>
  );
}

export function Placeholder({ title, body }: { title: string; body: string }) {
  return (
    <main className="page">
      <div className="topbar"><h1>{title}</h1></div>
      <section className="card"><p className="empty" style={{ padding: "40px 8px" }}>{body}</p></section>
    </main>
  );
}
