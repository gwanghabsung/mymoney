import type { Metadata, Viewport } from "next";
import { AppShell } from "@/components/AppShell";
import { THEME_SCRIPT } from "@/lib/theme";
import "./globals.css";

export const metadata: Metadata = {
  title: "가계부",
  description: "나만 쓰는 자취 가계부",
  appleWebApp: { capable: true, title: "가계부", statusBarStyle: "default" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#eef2f7" },
    { media: "(prefers-color-scheme: dark)", color: "#0d131d" },
  ],
};

/** 데이터를 받아 올 곳. 미리 연결해 두면 첫 요청이 그만큼 빨라진다 */
function supabaseOrigin() {
  try { return new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").origin; } catch { return null; }
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  const data = supabaseOrigin();
  return (
    <html lang="ko">
      <head>
        {/* 설정에서 고른 밝게/어둡게를 화면이 그려지기 전에 적용한다 (깜빡임 방지) */}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        {/* 글꼴과 데이터는 다른 곳에서 받는다. 연결을 미리 터 두고 시작한다 */}
        <link rel="preconnect" href="https://cdn.jsdelivr.net" crossOrigin="anonymous" />
        {data && <link rel="preconnect" href={data} crossOrigin="anonymous" />}
        {/* Pretendard (SIL OFL). Google Fonts 에 없어서 jsDelivr 에서 받는다 */}
        <link rel="stylesheet" crossOrigin="anonymous" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css" />
      </head>
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
