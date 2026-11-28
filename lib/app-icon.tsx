import { ImageResponse } from "next/og";

/**
 * 가계부 마크: 원화 ₩ 의 가로 두 줄이 장부의 괘선이 되도록 그렸다.
 * - ₩ 를 만드는 것도 가로 두 줄, 장부를 장부로 보이게 하는 것도 가로 줄이라 하나로 겹쳤다.
 * - 줄은 W 보다 좌우로 더 뻗어 나가 장부 한 쪽처럼 읽힌다.
 * - 선 하나 굵기로만 그려 48px 에서도 뭉치지 않는다.
 */
export function Mark({ size, color = "#ffffff" }: { size: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" fill="none"
      stroke={color} strokeLinecap="round" strokeLinejoin="round">
      <path d="M17 23 L33 77 L50 33 L67 77 L83 23" strokeWidth={11} />
      <path d="M9 47 L91 47" strokeWidth={8} />
      <path d="M9 63 L91 63" strokeWidth={8} />
    </svg>
  );
}

/**
 * 앱 아이콘 PNG.
 * - rounded: 브라우저 탭처럼 모서리를 직접 둥글게 해야 할 때 (아이폰·안드로이드는 알아서 자른다)
 * - safe: maskable 용. 기기가 동그랗게 잘라도 마크가 안 잘리게 더 작게 그린다
 */
export function appIcon(size: number, opts: { rounded?: boolean; safe?: boolean } = {}) {
  const glyph = Math.round(size * (opts.safe ? 0.44 : 0.58));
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
