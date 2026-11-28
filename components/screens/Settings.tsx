"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useBudgets, useCategories } from "@/lib/data";
import { monthKey, monthLabel, won } from "@/lib/format";
import { sb } from "@/lib/supabase";
import { Icon, IconTile } from "../Icon";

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
  const total = (budgets ?? []).reduce((a, b) => a + b.amount, 0);
  const tops = (cats ?? []).filter((c) => !c.parent_id && !c.hidden);
  const exp = tops.filter((c) => c.kind === "expense").length;
  const inc = tops.filter((c) => c.kind === "income").length;

  return (
    <main className="page">
      <BackBar title="설정" href="/" />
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
        <div className="row" aria-disabled>
          <IconTile name="repeat" color="#7a5fb0" small />
          <span className="main"><span className="t">정기지출</span><span className="s">다음 단계에서 열려요</span></span>
        </div>
      </div>
      <p className="set-title">알림</p>
      <div className="set">
        <div className="row" aria-disabled>
          <IconTile name="sparkles" color="#a86500" small />
          <span className="main"><span className="t">예산 알림 · 밤 기록 알림</span><span className="s">홈 화면에 설치하고 푸시를 켜는 단계에서 열려요</span></span>
        </div>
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

export function Placeholder({ title, body }: { title: string; body: string }) {
  return (
    <main className="page">
      <div className="topbar"><h1>{title}</h1></div>
      <section className="card"><p className="empty" style={{ padding: "40px 8px" }}>{body}</p></section>
    </main>
  );
}
