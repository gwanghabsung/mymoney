"use client";

import { Suspense, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAccounts } from "@/lib/data";
import { Icon } from "./Icon";
import { useOpenTx } from "./TxSheet";

const TABS: [href: string, icon: string, label: string][] = [
  ["/", "house", "홈"],
  ["/list", "list", "내역"],
  ["/stats", "chart-pie", "통계"],
  ["/assets", "wallet", "자산"],
  ["/dividend", "coins", "배당"],
];

const isOn = (path: string | null, href: string) =>
  path === null ? false : href === "/" ? path === "/" : path.startsWith(href);

// ───────── 휴대폰: 아래 탭 바 ─────────
function Bar({ path }: { path: string | null }) {
  return (
    <nav className="tabbar" aria-label="메뉴">
      {TABS.map(([href, icon, label]) => {
        const on = href === "/" ? isOn(path, "/") || !!path?.startsWith("/settings") || !!path?.startsWith("/inbox") : isOn(path, href);
        return (
          <Link key={href} href={href} className={`tab${on ? " on" : ""}`} aria-current={on ? "page" : undefined}>
            <Icon name={icon} />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

// ───────── PC: 왼쪽 메뉴 (CSS 로 1024px 이상에서만 보임) ─────────
function Side({ path }: { path: string | null }) {
  const open = useOpenTx();
  const { data: acc } = useAccounts();

  // 자산 탭 안에 있던 상품·주식 기록을 PC 에서는 메뉴로 꺼내 둔다 (쓰는 사람에게만)
  const SUBS: [href: string, icon: string, label: string, show: boolean][] = [
    ["/assets/products", "receipt", "상품 기록", !!acc?.groups.some((g) => g.is_product)],
    ["/assets/stocks", "trending-up", "주식 기록", !!acc?.groups.some((g) => g.is_stock)],
  ];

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
        {TABS.map(([href, icon, label]) => {
          const on = href === "/assets" ? path === "/assets" : isOn(path, href);
          return (
            <div key={href}>
              <Link href={href} className={`side-link${on ? " on" : ""}`} aria-current={on ? "page" : undefined}>
                <Icon name={icon} />{label}
              </Link>
              {href === "/assets" && SUBS.filter(([, , , show]) => show).map(([sub, subIcon, subLabel]) => (
                <Link key={sub} href={sub} className={`side-link side-sub${isOn(path, sub) ? " on" : ""}`}
                  aria-current={isOn(path, sub) ? "page" : undefined}>
                  <Icon name={subIcon} />{subLabel}
                </Link>
              ))}
            </div>
          );
        })}
      </nav>
      <nav className="side-links side-foot">
        <Link href="/inbox" className={`side-link${isOn(path, "/inbox") ? " on" : ""}`}><Icon name="inbox" />자동기록</Link>
        <Link href="/me" className={`side-link${isOn(path, "/me") ? " on" : ""}`}><Icon name="user" />마이페이지</Link>
        <Link href="/settings" className={`side-link${isOn(path, "/settings") ? " on" : ""}`}><Icon name="settings" />설정</Link>
      </nav>
    </aside>
  );
}

function Active() {
  const path = usePathname();
  return <><Bar path={path} /><Side path={path} /></>;
}

/** 메뉴 모양은 미리 그려 두고, 어느 메뉴가 켜졌는지는 요청 때 채운다 */
export function TabBar() {
  return (
    <Suspense fallback={<><Bar path={null} /><Side path={null} /></>}>
      <Active />
    </Suspense>
  );
}
