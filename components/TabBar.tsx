"use client";

import { Suspense } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "./Icon";

const TABS: [href: string, icon: string, label: string][] = [
  ["/", "house", "홈"],
  ["/list", "list", "내역"],
  ["/stats", "chart-pie", "통계"],
  ["/assets", "wallet", "자산"],
  ["/dividend", "coins", "배당"],
];

function Bar({ path }: { path: string | null }) {
  return (
    <nav className="tabbar" aria-label="메뉴">
      {TABS.map(([href, icon, label]) => {
        const on = path === null ? false : href === "/" ? path === "/" || path.startsWith("/settings") || path.startsWith("/inbox") : path.startsWith(href);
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

function ActiveBar() {
  return <Bar path={usePathname()} />;
}

/** 탭 모양은 미리 그려 두고, 어느 탭이 켜졌는지는 요청 때 채운다 */
export function TabBar() {
  return (
    <Suspense fallback={<Bar path={null} />}>
      <ActiveBar />
    </Suspense>
  );
}
