"use client";

import { useState } from "react";
import { useMonthTx } from "@/lib/data";
import { DAY_NAMES, dateKey, dayLabel, daysInMonth, monthKey, monthStart, short, won } from "@/lib/format";
import type { Kind } from "@/lib/types";
import { Icon } from "../Icon";
import { MonthNav } from "../MonthNav";
import { DayGroups, TxRow, netOf } from "../TxList";
import { useOpenTx } from "../TxSheet";
import { Seg, Skeleton } from "../ui";

export function ListScreen() {
  const [month, setMonth] = useState(monthKey(new Date()));
  const [view, setView] = useState<"cal" | "list">("cal");
  const [filter, setFilter] = useState<"all" | Kind>("all");
  const [picked, setPicked] = useState<string | null>(null);
  const { data: txs } = useMonthTx(month);
  const open = useOpenTx();

  const income = (txs ?? []).filter((t) => t.kind === "income").reduce((a, t) => a + t.amount, 0);
  const spent = (txs ?? []).filter((t) => t.kind === "expense").reduce((a, t) => a + t.amount, 0);
  const todayKey = dateKey(new Date());
  const isNow = month === monthKey(new Date());
  const selDay = picked && picked.startsWith(month) ? picked : isNow ? todayKey : `${month}-01`;

  return (
    <main className="page wide">
      <div className="topbar">
        <MonthNav month={month} onChange={(m) => { setMonth(m); setPicked(null); }} />
      </div>
      <Seg value={view} onChange={setView} options={[["cal", "달력"], ["list", "리스트"]]} />
      <div className="sum-strip num">
        <span>수입 <b className="inc">{won(income)}원</b></span>
        <span>지출 <b className="exp">{won(spent)}원</b></span>
      </div>

      {!txs ? <Skeleton h={360} /> : view === "cal" ? (
        <Calendar month={month} txs={txs} sel={selDay} todayKey={todayKey} onPick={setPicked} open={open} />
      ) : (
        <div className="list-only">
          <div className="chips" style={{ marginBottom: 4 }}>
            {([["all", "전체"], ["expense", "지출"], ["income", "수입"], ["transfer", "이체"]] as const).map(([v, l]) => (
              <button key={v} type="button" className={`chip${filter === v ? " on" : ""}`} onClick={() => setFilter(v)}>{l}</button>
            ))}
          </div>
          <DayGroups txs={filter === "all" ? txs : txs.filter((t) => t.kind === filter)} empty="이 달에는 기록이 없어요" />
        </div>
      )}

      <button type="button" className="fab" aria-label="기록하기"
        onClick={() => open(view === "cal" ? { date: new Date(`${selDay}T12:00`) } : undefined)}>
        <Icon name="plus" />
      </button>
    </main>
  );
}

function Calendar({ month, txs, sel, todayKey, onPick, open }: {
  month: string; txs: NonNullable<ReturnType<typeof useMonthTx>["data"]>; sel: string; todayKey: string;
  onPick: (d: string) => void; open: ReturnType<typeof useOpenTx>;
}) {
  const first = monthStart(month).getDay();
  const n = daysInMonth(month);
  // 한 번 훑으면서 날짜별 합계와 날짜별 기록을 같이 만든다
  const byDay = new Map<string, { e: number; i: number }>();
  const txByDay = new Map<string, typeof txs>();
  for (const t of txs) {
    const k = dateKey(new Date(t.occurred_at));
    const v = byDay.get(k) ?? { e: 0, i: 0 };
    if (t.kind === "expense") v.e += t.amount;
    if (t.kind === "income") v.i += t.amount;
    byDay.set(k, v);
    const got = txByDay.get(k);
    if (got) got.push(t); else txByDay.set(k, [t]);
  }
  const cells: (number | null)[] = [...Array(first).fill(null), ...Array.from({ length: n }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  const dayTx = txByDay.get(sel) ?? [];
  const net = netOf(dayTx);

  return (
    <div className="cols lean">
      <div className="col">
      <div className="cal">
        <div className="cal-w">{DAY_NAMES.map((d) => <span key={d}>{d}</span>)}</div>
        <div className="cal-g">
          {cells.map((d, i) => {
            if (!d) return <div key={`b${i}`} />;
            const k = `${month}-${String(d).padStart(2, "0")}`;
            const v = byDay.get(k);
            const cls = ["cal-d", i % 7 === 0 && "sun", k === todayKey && "today", k === sel && "sel", k > todayKey && "future"].filter(Boolean).join(" ");
            return (
              <button key={k} type="button" className={cls} onClick={() => onPick(k)} aria-label={`${d}일`} aria-pressed={k === sel}>
                <span className="d num">{d}</span>
                {!!v?.e && <span className="e">-{short(v.e)}</span>}
                {!!v?.i && <span className="i">+{short(v.i)}</span>}
              </button>
            );
          })}
        </div>
      </div>
      </div>
      <div className="col">
      <div className="day-head">
        <b>{dayLabel(new Date(`${sel}T00:00`))}</b>
        <span className={`num${net > 0 ? " inc" : ""}`}>{net > 0 ? "+" : net < 0 ? "-" : ""}{won(Math.abs(net))}원</span>
      </div>
      <section className="card tight">
        {dayTx.length
          ? dayTx.map((t) => <TxRow key={t.id} tx={t} />)
          : <p className="empty">이 날은 기록이 없어요</p>}
        {/* PC 에는 떠 있는 + 단추가 없어서, 고른 날에 바로 적는 길을 여기에 둔다 */}
        <button type="button" className="day-add" onClick={() => open({ date: new Date(`${sel}T12:00`) })}>
          <Icon name="plus" />{Number(sel.slice(8))}일에 기록하기
        </button>
      </section>
      </div>
    </div>
  );
}
