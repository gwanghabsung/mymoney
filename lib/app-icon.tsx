import { ImageResponse } from "next/og";

/**
 * 가계부 마크: 장부 괘선 두 줄 위로 새싹이 올라오는 모양.
 * - 가로 두 줄은 장부의 줄이자 원화 기호(₩)의 두 줄. 그 위에서 돈이 자란다는 뜻.
 * - 잎은 채운 면, 줄기와 줄은 같은 굵기의 선 하나로 그려 48px 에서도 뭉치지 않는다.
 */
export function Mark({ size, color = "#ffffff" }: { size: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" fill="none">
      {/* 잎 둘: 오른쪽이 크고 왼쪽이 작아 자라는 방향이 보인다 */}
      <path d="M51 44 C 56 28 68 15 84 11 C 82 31 70 43 51 44 Z" fill={color} />
      <path d="M49 44 C 45 31 36 22 19 19 C 21 35 32 43 49 44 Z" fill={color} />
      {/* 줄기 */}
      <path d="M50 67 L50 40" stroke={color} strokeWidth={9} strokeLinecap="round" />
      {/* 장부 줄 두 개. 작은 크기에서도 두 줄로 보이게 사이를 띄운다 */}
      <path d="M13 67 L87 67" stroke={color} strokeWidth={7} strokeLinecap="round" />
      <path d="M13 85 L87 85" stroke={color} strokeWidth={7} strokeLinecap="round" />
    </svg>
  );
}

/**
 * 앱 아이콘 PNG.
 * - rounded: 브라우저 탭처럼 모서리를 직접 둥글게 해야 할 때 (아이폰·안드로이드는 알아서 자른다)
 * - safe: maskable 용. 기기가 동그랗게 잘라도 마크가 안 잘리게 더 작게 그린다
 */
export function appIcon(size: number, opts: { rounded?: boolean; safe?: boolean } = {}) {
  const glyph = Math.round(size * (opts.safe ? 0.48 : 0.62));
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center",
          background: "#1e3a64", borderRadius: opts.rounded ? Math.round(size * 0.22) : 0,
        }}
      >
        <Mark size={glyph} />
      </div>
    ),
    { width: size, height: size },
  );
}
