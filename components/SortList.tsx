"use client";

import { useRef, useState } from "react";
import { Icon } from "./Icon";

type Item = { id: string; fixed?: boolean };

/**
 * 손잡이를 잡고 끌어 자리를 바꾸는 목록. 손가락과 마우스 모두 같은 코드로 움직인다.
 * fixed 인 줄(숨긴 카테고리 같은 것)은 잡을 수 없고 늘 뒤에 남는다.
 */
export function SortList<T extends Item>({ items, onDone, children }: {
  items: T[];
  onDone: (ids: string[]) => void;
  children: (item: T) => React.ReactNode;
}) {
  const [order, setOrder] = useState<string[] | null>(null);  // 끌어 놓은 직후 잠깐 쓰는 차례
  const [drag, setDrag] = useState<{ id: string; from: number; to: number; dy: number; h: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const grab = useRef<{ startY: number; top: number; h: number; max: number } | null>(null);

  const ids = items.map((i) => i.id);
  // 끌어 놓은 차례는 서버 차례가 따라올 때까지만 쓴다. 목록이 바뀌면(탭 전환·추가·삭제) 저절로 버려진다
  const shown = order && order.length === ids.length && order.every((id) => ids.includes(id)) ? order : ids;
  const list = shown.map((id) => items.find((i) => i.id === id)!).filter(Boolean);
  const movable = list.filter((i) => !i.fixed).length;

  function down(e: React.PointerEvent, index: number) {
    const rows = box.current?.children;
    const row = rows?.[index] as HTMLElement | undefined;
    if (!row) return;
    e.preventDefault();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    const h = row.offsetHeight;
    grab.current = { startY: e.clientY, top: row.offsetTop, h, max: movable - 1 };
    setDrag({ id: list[index].id, from: index, to: index, dy: 0, h });
  }

  function move(e: React.PointerEvent) {
    const g = grab.current;
    if (!g || !drag) return;
    const dy = e.clientY - g.startY;
    const to = Math.max(0, Math.min(g.max, drag.from + Math.round(dy / g.h)));
    setDrag({ ...drag, dy, to });
  }

  function up() {
    const d = drag;
    grab.current = null;
    setDrag(null);
    if (!d || d.to === d.from) return;
    const next = shown.slice();
    next.splice(d.to, 0, next.splice(d.from, 1)[0]);
    setOrder(next);
    onDone(next);
  }

  return (
    <div ref={box} className="sortable">
      {list.map((item, i) => {
        let shift = 0;
        if (drag && i !== drag.from) {
          if (drag.from < i && i <= drag.to) shift = -drag.h;
          else if (drag.to <= i && i < drag.from) shift = drag.h;
        }
        const held = drag?.from === i;
        return (
          <div key={item.id} className={`sort-row${held ? " held" : ""}${item.fixed ? " fixed" : ""}`}
            style={{ transform: `translateY(${held ? drag!.dy : shift}px)`, transition: held ? "none" : undefined }}>
            {children(item)}
            {!item.fixed && movable > 1 && (
              <button type="button" className="grip" aria-label="끌어서 자리 바꾸기"
                onPointerDown={(e) => down(e, i)} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
                <Icon name="grip-vertical" />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
