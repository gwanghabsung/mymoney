"use client";

import { addMonths, monthKey, parseMonth } from "@/lib/format";
import { Icon } from "./Icon";

/** ‹ 2026년 11월 › . 이번 달보다 뒤로는 못 간다 */
export function MonthNav({ month, onChange, withYear = true }: { month: string; onChange: (m: string) => void; withYear?: boolean }) {
  const { y, m } = parseMonth(month);
  const isNow = month >= monthKey(new Date());
  return (
    <span style={{ display: "flex", alignItems: "center", gap: 2 }}>
      <button type="button" className="icon-btn" aria-label="이전 달" onClick={() => onChange(addMonths(month, -1))}>
        <Icon name="chevron-left" />
      </button>
      <span className="month-btn num">{withYear ? `${y}년 ${m}월` : `${m}월`}</span>
      <button type="button" className="icon-btn" aria-label="다음 달" disabled={isNow} onClick={() => onChange(addMonths(month, 1))}>
        <Icon name="chevron-right" />
      </button>
    </span>
  );
}

export function YearNav({ year, onChange }: { year: number; onChange: (y: number) => void }) {
  const isNow = year >= new Date().getFullYear();
  return (
    <span style={{ display: "flex", alignItems: "center", gap: 2 }}>
      <button type="button" className="icon-btn" aria-label="이전 해" onClick={() => onChange(year - 1)}><Icon name="chevron-left" /></button>
      <span className="month-btn num">{year}년</span>
      <button type="button" className="icon-btn" aria-label="다음 해" disabled={isNow} onClick={() => onChange(year + 1)}><Icon name="chevron-right" /></button>
    </span>
  );
}
