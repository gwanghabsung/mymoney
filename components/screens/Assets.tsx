"use client";

import { useState } from "react";
import { saveAccount, saveGroup, useAccounts, type AccountsData } from "@/lib/data";
import { josa, onlyDigits, won } from "@/lib/format";
import type { AssetGroup } from "@/lib/types";
import { Icon, IconTile, PICKABLE_COLORS, PICKABLE_ICONS } from "../Icon";
import { Sheet, Skeleton, Switch, useBusy, useToast } from "../ui";

type Acc = AccountsData["accounts"][number];
type Editing = { type: "account"; groupId: string; acc?: Acc } | { type: "group"; group?: AssetGroup } | null;

export function Assets() {
  const { data } = useAccounts();
  const [editing, setEditing] = useState<Editing>(null);

  if (!data) return <main className="page"><div className="topbar"><h1>자산</h1></div><Skeleton h={180} /><Skeleton h={240} /></main>;

  const visible = data.accounts.filter((a) => !a.hidden);
  const sumOf = (g: AssetGroup) => visible.filter((a) => a.group_id === g.id).reduce((s, a) => s + a.balance, 0);
  const total = visible.reduce((s, a) => s + a.balance, 0);
  const shares = data.groups.map((g) => ({ g, v: sumOf(g) })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v);
  const positive = shares.reduce((s, x) => s + x.v, 0) || 1;

  return (
    <main className="page wide">
      <div className="topbar">
        <h1>자산</h1>
        <button type="button" className="icon-btn" aria-label="새 그룹 만들기" onClick={() => setEditing({ type: "group" })}><Icon name="folder-plus" /></button>
      </div>
      <section className="card">
        <p className="cap">순자산</p>
        <p className={`big num${total < 0 ? " danger" : ""}`}>{won(total)}원</p>
        {shares.length > 0 && (
          <>
            <div className="stack">{shares.map(({ g, v }) => <i key={g.id} style={{ flex: `${v} 0 0`, background: g.color }} />)}</div>
            <div className="legend-row num">
              {shares.map(({ g, v }) => {
                const p = (v / positive) * 100;
                return <span key={g.id}><i style={{ background: g.color }} />{g.name} {p < 1 ? p.toFixed(1) : Math.round(p)}%</span>;
              })}
            </div>
          </>
        )}
      </section>

      <div className="groups">
      {data.groups.map((g) => {
        const list = data.accounts.filter((a) => a.group_id === g.id);
        return (
          <section key={g.id} className="card" style={{ padding: "16px 20px" }}>
            <button type="button" className="ag-head" style={{ width: "100%", textAlign: "left" }} onClick={() => setEditing({ type: "group", group: g })}>
              <IconTile name={g.icon} color={g.color} small />
              <span><span className="t" style={{ display: "block" }}>{g.name}</span><span className="s" style={{ display: "block" }}>{list.filter((a) => !a.hidden).length}개</span></span>
              <span className="amt num">{won(sumOf(g))}원</span>
            </button>
            {list.map((a) => (
              <button key={a.id} type="button" className="ag-item" style={a.hidden ? { opacity: .45 } : undefined} onClick={() => setEditing({ type: "account", groupId: g.id, acc: a })}>
                <span className="main"><span className="t" style={{ display: "block" }}>{a.name}</span>{(a.memo || a.hidden) && <span className="s" style={{ display: "block" }}>{a.hidden ? "숨김" : a.memo}</span>}</span>
                <span className={`v num${a.balance < 0 ? " danger" : ""}`}>{won(a.balance)}원</span>
              </button>
            ))}
            <button type="button" className="ag-add" onClick={() => setEditing({ type: "account", groupId: g.id })}><Icon name="plus" />{g.name} 추가</button>
          </section>
        );
      })}
      </div>

      <div className="narrow-center">
      <button type="button" className="btn l soft" onClick={() => setEditing({ type: "group" })}><Icon name="folder-plus" />새 그룹 만들기</button>
      <p className="cap-s center" style={{ marginTop: 10 }}>연금, 코인처럼 이름을 직접 정할 수 있어요. 그룹도 자산도 개수 제한이 없어요.</p>
      </div>

      <Sheet open={!!editing} onClose={() => setEditing(null)} label="자산">
        {editing?.type === "account" && <AccountForm key={editing.acc?.id ?? `new-${editing.groupId}`} groups={data.groups} groupId={editing.groupId} acc={editing.acc} onDone={() => setEditing(null)} />}
        {editing?.type === "group" && <GroupForm key={editing.group?.id ?? "new"} group={editing.group} count={data.groups.length} onDone={() => setEditing(null)} />}
      </Sheet>
    </main>
  );
}

function AccountForm({ groups, groupId, acc, onDone }: { groups: AssetGroup[]; groupId: string; acc?: Acc; onDone: () => void }) {
  const [gid, setGid] = useState(groupId);
  const [name, setName] = useState(acc?.name ?? "");
  const [memo, setMemo] = useState(acc?.memo ?? "");
  const [balance, setBalance] = useState(acc?.balance ?? 0);
  const [hidden, setHidden] = useState(acc?.hidden ?? false);
  const { run, busy } = useBusy();
  const toast = useToast();
  const gName = groups.find((g) => g.id === gid)?.name ?? "자산";

  async function save() {
    if (!name.trim()) { toast("이름을 적어 주세요"); return; }
    // 잔액을 고치면 기록은 그대로 두고 시작 금액만 맞춘다
    const opening = acc ? acc.opening_balance + (balance - acc.balance) : balance;
    const ok = await run(() => saveAccount({ id: acc?.id, group_id: gid, name: name.trim(), memo: memo.trim() || null, opening_balance: opening, hidden }));
    if (ok) { toast(acc ? "저장했어요" : `${josa(name.trim(), "을", "를")} 추가했어요`); onDone(); }
  }

  return (
    <div>
      <p className="mid">{acc ? `${acc.name} 고치기` : "자산 추가"}</p>
      <p className="lbl">어느 그룹에 넣을까요?</p>
      <div className="chips wrap">
        {groups.map((g) => <button key={g.id} type="button" className={`chip soft${g.id === gid ? " on" : ""}`} onClick={() => setGid(g.id)}>{g.name}</button>)}
      </div>
      <label className="lbl" htmlFor="acc-name">이름</label>
      <input id="acc-name" className="input" value={name} maxLength={20} onChange={(e) => setName(e.target.value)} placeholder="예: 청년도약계좌" autoFocus={!acc} />
      <label className="lbl" htmlFor="acc-bal">지금 들어 있는 돈</label>
      <input id="acc-bal" className="input num" inputMode="numeric" value={balance ? won(balance) : ""} placeholder="0"
        onChange={(e) => setBalance(Math.min(onlyDigits(e.target.value), 99_999_999_999))} />
      <label className="lbl" htmlFor="acc-memo">메모 <span style={{ color: "var(--ink3)" }}>(안 적어도 돼요)</span></label>
      <input id="acc-memo" className="input" value={memo} maxLength={40} onChange={(e) => setMemo(e.target.value)} placeholder="예: 2028년 6월 만기" />
      {acc && (
        <div className="row" style={{ paddingTop: 16 }}>
          <span className="main"><span className="t" style={{ fontSize: 15 }}>숨기기</span><span className="s">해지한 통장처럼. 지난 기록은 남아요</span></span>
          <Switch on={hidden} onChange={setHidden} label="숨기기" />
        </div>
      )}
      <button type="button" className="btn primary" style={{ marginTop: 18 }} onClick={save} disabled={busy}>
        {acc ? "저장하기" : `${gName} 추가하기`}
      </button>
    </div>
  );
}

function GroupForm({ group, count, onDone }: { group?: AssetGroup; count: number; onDone: () => void }) {
  const [name, setName] = useState(group?.name ?? "");
  const [icon, setIcon] = useState(group?.icon ?? "wallet");
  const [color, setColor] = useState(group?.color ?? PICKABLE_COLORS[1]);
  const { run, busy } = useBusy();
  const toast = useToast();

  async function save() {
    if (!name.trim()) { toast("이름을 적어 주세요"); return; }
    const ok = await run(() => saveGroup({ id: group?.id, name: name.trim(), icon, color, ...(group ? {} : { sort: count + 1 }) }));
    if (ok) { toast(group ? "저장했어요" : `${name.trim()} 그룹을 만들었어요`); onDone(); }
  }

  return (
    <div>
      <p className="mid">{group ? `${group.name} 그룹 고치기` : "새 그룹"}</p>
      <label className="lbl" htmlFor="grp-name">이름</label>
      <input id="grp-name" className="input" value={name} maxLength={12} onChange={(e) => setName(e.target.value)} placeholder="예: 연금" autoFocus={!group} />
      <p className="lbl">아이콘</p>
      <div className="icon-pick">
        {PICKABLE_ICONS.map((n) => (
          <button key={n} type="button" className={n === icon ? "on" : ""} onClick={() => setIcon(n)} aria-label={n} aria-pressed={n === icon}>
            <IconTile name={n} color={color} />
          </button>
        ))}
      </div>
      <p className="lbl">색</p>
      <div className="colors">
        {PICKABLE_COLORS.map((col) => (
          <button key={col} type="button" className={col === color ? "on" : ""} style={{ background: col }} onClick={() => setColor(col)} aria-label={`색 ${col}`} aria-pressed={col === color} />
        ))}
      </div>
      <button type="button" className="btn primary" style={{ marginTop: 18 }} onClick={save} disabled={busy}>
        {group ? "저장하기" : "그룹 만들기"}
      </button>
    </div>
  );
}
