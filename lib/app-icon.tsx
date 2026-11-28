import { ImageResponse } from "next/og";

/**
 * 앱 아이콘: 네이비 바탕에 흰 지갑(Lucide wallet 모양). 홈 화면·알림·탭 아이콘이 모두 이 그림을 쓴다.
 * rounded 가 false 면 꽉 찬 사각형(아이폰은 모서리를 알아서 둥글게 자르고, maskable 아이콘도 꽉 차야 한다).
 */
export function appIcon(size: number, rounded = false) {
  const glyph = Math.round(size * 0.52);
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center",
          background: "#1e3a64", borderRadius: rounded ? Math.round(size * 0.22) : 0,
        }}
      >
        <svg width={glyph} height={glyph} viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1" />
          <path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4" />
        </svg>
      </div>
    ),
    { width: size, height: size },
  );
}
