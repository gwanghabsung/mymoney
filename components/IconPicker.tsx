"use client";

import { useState } from "react";
import { COMMON_ICONS, Icon, IconTile, PICKABLE_ICONS } from "./Icon";

/**
 * 아이콘 고르기. 자주 쓰는 것 세 줄만 먼저 보여 주고, 나머지는 [전체 보기] 를 눌러야 나온다.
 * 지금 고른 것이 세 줄 안에 없으면 그것도 같이 보여 준다 (고른 게 안 보이면 안 되니까).
 */
export function IconPicker({ value, color, onChange }: { value: string; color: string; onChange: (name: string) => void }) {
  const [all, setAll] = useState(false);
  const shown = all || COMMON_ICONS.includes(value) ? (all ? PICKABLE_ICONS : COMMON_ICONS) : [...COMMON_ICONS, value];

  return (
    <>
      <div className="icon-pick">
        {shown.map((n) => (
          <button key={n} type="button" className={n === value ? "on" : ""} onClick={() => onChange(n)} aria-label={n} aria-pressed={n === value}>
            <IconTile name={n} color={color} />
          </button>
        ))}
      </div>
      <button type="button" className="link-btn" onClick={() => setAll(!all)} aria-expanded={all}>
        {all ? "접기" : `전체 보기 (${PICKABLE_ICONS.length}개)`}
        <Icon name={all ? "chevron-up" : "chevron-down"} />
      </button>
    </>
  );
}
