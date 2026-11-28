"use client";

import { useEffect, useRef, useState } from "react";
import { short, won } from "@/lib/format";

export type Series = { values: (number | null)[]; color: string; area?: boolean; tip?: boolean };

/**
 * 12칸 꺾은선. values 는 1~12월(아직 안 온 달은 null).
 * zoom 이면 0부터가 아니라 값이 움직이는 구간만 크게 그린다 (카테고리 상세).
 */
export function LineChart({ series, sel, zoom, onPick, label, labels }: {
  series: Series[]; sel: number; zoom?: boolean; onPick?: (i: number) => void; label: string;
  /** 가로 눈금에 쓸 글자. 안 주면 1,2,3… 달 번호 */
  labels?: string[];
}) {
  // 화면이 넓어도 글씨가 커지지 않게, 그려지는 폭을 실제 폭에 맞춘다
  const ref = useRef<SVGSVGElement>(null);
  const [W, setW] = useState(320);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const H = W > 420 ? 220 : 172, L = 6, R = 6, T = 34, B = 22;
  // 점이 몇 개든 그 폭에 맞춘다 (한 해 12개, 전체 보기면 더 많다)
  const n = Math.max(2, ...series.map((s2) => s2.values.length));
  const tick = Math.ceil(n / 12);
  const tickText = (m: number) => labels?.[m] ?? String(m + 1);
  const all = series.flatMap((s) => s.values.filter((v): v is number => v != null));
  const hi = Math.max(1, ...all), lo = Math.min(...(all.length ? all : [0]));
  const span = zoom ? Math.max((hi - lo) * 1.6, hi * 0.2) : hi * 1.08;
  const mag = Math.pow(10, Math.floor(Math.log10(span)));
  const step = (Math.ceil(span / mag) * mag) / 2;
  const min = zoom ? Math.max(0, Math.floor((lo - (hi - lo) * 0.3) / step) * step) : 0;
  let max = min + step * 2;
  while (max < hi * 1.02) max += step;
  const x = (i: number) => L + (i * (W - L - R)) / (n - 1);
  const y = (v: number) => T + (1 - (v - min) / (max - min)) * (H - T - B);
  const base = y(min);
  const tipSeries = series.find((s) => s.tip);
  const tipVal = tipSeries?.values[sel];
  const tipText = tipVal != null ? `${labels?.[sel] ?? `${sel + 1}월`} ${won(tipVal)}원` : null;
  const tw = tipText ? tipText.length * 6.1 + 16 : 0;
  const tx = Math.min(Math.max(x(sel) - tw / 2, 0), W - tw);

  return (
    <svg ref={ref} className="lc" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
      {[max, (max + min) / 2].map((g) => (
        <g key={g}>
          <line x1={L} x2={W - R} y1={y(g)} y2={y(g)} style={{ stroke: "var(--line)" }} strokeDasharray="3 4" />
          <text x={L} y={y(g) - 5} fontSize="9.5" style={{ fill: "var(--ink3)" }}>{short(g)}</text>
        </g>
      ))}
      <line x1={L} x2={W - R} y1={base} y2={base} style={{ stroke: "var(--line)" }} />
      {min > 0 && <text x={L} y={base - 5} fontSize="9.5" style={{ fill: "var(--ink3)" }}>{short(min)}</text>}
      <line x1={x(sel)} x2={x(sel)} y1={T - 6} y2={base} style={{ stroke: "var(--fill-2)" }} strokeWidth="1.5" />
      {Array.from({ length: n }, (_, m) => (m % tick === 0 || m === sel ? (
        <text key={m} x={x(m)} y={H - 6} fontSize="10" textAnchor="middle" fontWeight={m === sel ? 700 : 500}
          style={{ fill: m === sel ? "var(--ink)" : "var(--ink3)" }}>{tickText(m)}</text>
      ) : null))}
      {series.map((s, si) => {
        const pts = s.values.map((v, i) => (v == null ? null : ([x(i), y(v)] as const))).filter((p): p is readonly [number, number] => !!p);
        if (!pts.length) return null;
        const line = pts.map(([a, b]) => `${a.toFixed(1)},${b.toFixed(1)}`).join(" ");
        return (
          <g key={si}>
            {s.area && <path d={`M${pts[0][0]},${base} L${line.replaceAll(" ", " L")} L${pts[pts.length - 1][0]},${base} Z`} style={{ fill: s.color, opacity: 0.08 }} />}
            <polyline points={line} fill="none" style={{ stroke: s.color }} strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" />
            {s.values.map((v, i) =>
              v == null ? null : i === sel ? (
                <circle key={i} cx={x(i)} cy={y(v)} r="4.6" style={{ fill: s.color, stroke: "var(--surface)" }} strokeWidth="2" />
              ) : (
                <circle key={i} cx={x(i)} cy={y(v)} r="2.4" style={{ fill: "var(--surface)", stroke: s.color }} strokeWidth="1.6" />
              ),
            )}
          </g>
        );
      })}
      {tipText && (
        <g>
          <rect x={tx} y={4} width={tw} height={22} rx={8} style={{ fill: "var(--ink)" }} />
          <text x={tx + tw / 2} y={19} fontSize="11" fontWeight="700" textAnchor="middle" style={{ fill: "var(--surface)" }}>{tipText}</text>
        </g>
      )}
      {onPick && Array.from({ length: n }, (_, i) => (
        <rect key={`hit${i}`} x={x(i) - (W - L - R) / (n - 1) / 2} y={0} width={(W - L - R) / (n - 1)} height={H}
          fill="transparent" style={{ cursor: "pointer" }}
          onClick={() => onPick(i)} aria-label={`${tickText(i)} 보기`} />
      ))}
    </svg>
  );
}

export function Donut({ parts, label }: { parts: { value: number; color: string }[]; label: string }) {
  const total = parts.reduce((a, p) => a + p.value, 0) || 1;
  const R = 15.9155;
  const lens = parts.map((p) => (p.value / total) * 100);
  const offsets = lens.map((_, i) => lens.slice(0, i).reduce((a, b) => a + b, 0));
  return (
    <svg className="donut" viewBox="0 0 42 42" role="img" aria-label={label}>
      <circle cx="21" cy="21" r={R} fill="none" style={{ stroke: "var(--fill-2)" }} strokeWidth="6" />
      {parts.map((p, i) => (
        <circle key={i} cx="21" cy="21" r={R} fill="none" style={{ stroke: p.color }} strokeWidth="6"
          strokeDasharray={`${Math.max(lens[i] - 0.4, 0).toFixed(2)} ${(100 - lens[i] + 0.4).toFixed(2)}`} strokeDashoffset={(-offsets[i]).toFixed(2)} />
      ))}
    </svg>
  );
}

/** 차트 색: 카테고리 색이 비슷한 계열이 많아서 순위대로 구분되는 색을 준다 */
export const CHART_COLORS = ["var(--brand)", "#c2703d", "#5a8fc8", "#3f8f6a", "#7a5fb0", "#b98a5e", "#c8323a", "#9a6a12"];
export const REST_COLOR = "#9aa6b8";
