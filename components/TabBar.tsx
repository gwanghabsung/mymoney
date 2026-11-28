"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAccounts } from "@/lib/data";
import { Icon } from "./Icon";
import { useOpenTx } from "./TxSheet";

/** 휴대폰 아래 탭 바. 나머지는 [더보기] 안에 */
const TABS: [href: string, icon: string, label: string][] = [
  ["/", "house", "홈"],
  ["/list", "list", "내역"],
  ["/stats", "chart-pie", "통계"],
  ["/assets", "wallet", "자산"],
];

type Item = { href: string; icon: string; label: string; sub?: boolean };

const isOn = (path: string | null, href: string) =>
  path === null ? false : href === "/" ? path === "/" : path.startsWith(href);

/** 메뉴 전체. 자산 아래에 상품·주식 기록을 한 단 들여서 둔다 */
function useMenu(): Item[] {
  const { data: acc } = useAccounts();
  return [
    { href: "/", icon: "house", label: "홈" },
    { href: "/list", icon: "list", label: "내역" },
    { href: "/stats", icon: "chart-pie", label: "통계" },
    { href: "/assets", icon: "wallet", label: "자산" },
    ...(acc?.groups.some((g) => g.is_product) ? [{ href: "/assets/products", icon: "receipt", label: "상품 기록", sub: true }] : []),
    ...(acc?.groups.some((g) => g.is_stock) ? [{ href: "/assets/stocks", icon: "trending-up", label: "주식 기록", sub: true }] : []),
    { href: "/dividend", icon: "coins", label: "배당" },
    { href: "/settings/budget", icon: "target", label: "예산" },
    { href: "/settings/recurring", icon: "repeat", label: "정기지출" },
  ];
}

const FOOT: Item[] = [
  { href: "/inbox", icon: "inbox", label: "자동기록" },
  { href: "/me", icon: "user", label: "마이페이지" },
  { href: "/settings", icon: "settings", label: "설정" },
];

/** 메뉴 한 줄. 자산과 설정은 더 깊은 화면에서 같이 켜지지 않게 딱 맞을 때만 켠다 */
function NavLink({ item, path, onGo }: { item: Item; path: string | null; onGo?: () => void }) {
  const exact = item.href === "/assets" || item.href === "/settings";
  const on = exact ? path === item.href : isOn(path, item.href);
  return (
    <Link href={item.href} onClick={onGo}
      className={`side-link${item.sub ? " side-sub" : ""}${on ? " on" : ""}`} aria-current={on ? "page" : undefined}>
      <Icon name={item.icon} />{item.label}
    </Link>
  );
}

// ───────── 휴대폰: 아래 탭 바 ─────────
function Bar({ path, onMore }: { path: string | null; onMore: () => void }) {
  return (
    <nav className="tabbar" aria-label="메뉴">
      {TABS.map(([href, icon, label]) => {
        const on = isOn(path, href);
        return (
          <Link key={href} href={href} className={`tab${on ? " on" : ""}`} aria-current={on ? "page" : undefined}>
            <Icon name={icon} />
            {label}
          </Link>
        );
      })}
      <button type="button" className="tab" onClick={onMore} aria-label="더보기 메뉴 열기">
        <Icon name="menu" />
        더보기
      </button>
    </nav>
  );
}

// ───────── 휴대폰: 오른쪽에서 나오는 더보기 ─────────
function More({ path, open, onClose }: { path: string | null; open: boolean; onClose: () => void }) {
  const menu = useMenu();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <>
      <div className="dim drawer-dim" onClick={onClose} />
      <nav className="drawer" role="dialog" aria-modal="true" aria-label="메뉴">
        <div className="drawer-top">
          <span className="side-brand" style={{ margin: 0, padding: 0 }}>메뉴</span>
          <button type="button" className="icon-btn" aria-label="닫기" onClick={onClose}><Icon name="x" /></button>
        </div>
        <div className="side-links">
          {menu.map((item) => <NavLink key={item.href} item={item} path={path} onGo={onClose} />)}
        </div>
        <div className="side-links side-foot">
          {FOOT.map((item) => <NavLink key={item.href} item={item} path={path} onGo={onClose} />)}
        </div>
      </nav>
    </>
  );
}

// ───────── PC: 왼쪽 메뉴 (CSS 로 1024px 이상에서만 보임) ─────────
function Side({ path }: { path: string | null }) {
  const open = useOpenTx();
  const menu = useMenu();

  // PC 에서는 N 키로 바로 기록하기 (글자 입력 중에는 무시)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "n" && e.key !== "N") return;
      if (e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;
      const el = document.activeElement as HTMLElement | null;
      if (el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName))) return;
      if (document.querySelector(".sheet")) return;
      if (!window.matchMedia("(min-width: 1024px)").matches) return;
      e.preventDefault();
      open();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <aside className="sidenav" aria-label="메뉴">
      <Link href="/" className="side-brand">가계부</Link>
      <button type="button" className="btn l primary side-add" onClick={() => open()}>
        <Icon name="plus" />기록하기<kbd>N</kbd>
      </button>
      <nav className="side-links">
        {menu.map((item) => <NavLink key={item.href} item={item} path={path} />)}
      </nav>
      <nav className="side-links side-foot">
        {FOOT.map((item) => <NavLink key={item.href} item={item} path={path} />)}
      </nav>
    </aside>
  );
}

function Active() {
  const path = usePathname();
  // 메뉴를 누르면 서랍이 스스로 닫히니 길이 바뀌는 걸 따로 보지 않아도 된다
  const [more, setMore] = useState(false);
  return (
    <>
      <Bar path={path} onMore={() => setMore(true)} />
      <More path={path} open={more} onClose={() => setMore(false)} />
      <Side path={path} />
    </>
  );
}

/** 메뉴 모양은 미리 그려 두고, 어느 메뉴가 켜졌는지는 요청 때 채운다 */
export function TabBar() {
  return (
    <Suspense fallback={<><Bar path={null} onMore={() => {}} /><Side path={null} /></>}>
      <Active />
    </Suspense>
  );
}
