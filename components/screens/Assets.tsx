"use client";

import { useState } from "react";
import { saveAccount, saveGroup, useAccounts, type AccountsData } from "@/lib/data";
import { josa, onlyDigits, won } from "@/lib/format";
import type { AssetGroup } from "@/lib/types";
import { Icon, IconTile, PICKABLE_COLORS, PICKABLE_ICONS } from "../Icon";
import { Seg, Sheet, Skeleton, Switch, useBusy, useToast } from "../ui";

type Acc = AccountsData["accounts"][number];
type Editing = { type: "account"; groupId: string; acc?: Acc } | { type: "group"; group?: AssetGroup } | null;

/** 부채 계좌는 잔액을 마이너스로 저장한다. 화면에는 "남은 빚"을 +로 보여 준다. */
const owed = (balance: number) => -balance;

export function Assets() {
  const { data } = useAccounts();
  const [editing, setEditing] = useState<Editing>(null);

  if (!data) return <main className="page"><div className="topbar"><h1>자산</h1></div><Skeleton h={180} /><Skeleton h={240} /></main>;

  const visible = data.accounts.filter((a) => !a.hidden);
  const sumOf = (g: AssetGroup) => visible.filter((a) => a.group_id === g.id).reduce((s, a) => s + a.balance, 0);
  const assetGroups = data.groups.filter((g) => g.kind !== "debt");
  const debtGroups = data.groups.filter((g) => g.kind === "debt");
  const assetTotal = assetGroups.reduce((s, g) => s + sumOf(g), 0);
  const debtTotal = debtGroups.reduce((s, g) => s + owed(sumOf(g)), 0);
  const net = assetTotal - debtTotal;
  const shares = assetGroups.map((g) => ({ g, v: sumOf(g) })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v);
  const positive = shares.reduce((s, x) => s + x.v, 0) || 1;

  return (
    <main className="page wide">
      <div className="topbar">
        <h1>자산</h1>
        <button type="button" className="icon-btn" aria-label="새 그룹 만들기" onClick={() => setEditing({ type: "group" })}><Icon name="folder-plus" /></button>
      </div>
      <section className="card">
        <p className="cap">순자산</p>
        <p className={`big num${net < 0 ? " danger" : ""}`}>{won(net)}원</p>
        {debtTotal > 0 && (
          <p className="cap num" style={{ marginTop: 8 }}>
            자산 <b style={{ fontWeight: 600, color: "var(--ink)" }}>{won(assetTotal)}원</b>
            <span style={{ margin: "0 6px", color: "var(--ink3)" }}>-</span>
            빚 <b className="danger" style={{ fontWeight: 600 }}>{won(debtTotal)}원</b>
          </p>
        )}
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
          const debt = g.kind === "debt";
          const list = data.accounts.filter((a) => a.group_id === g.id);
          const sum = debt ? owed(sumOf(g)) : sumOf(g);
          return (
            <section key={g.id} className="card" style={{ padding: "16px 20px" }}>
              <button type="button" className="ag-head" style={{ width: "100%", textAlign: "left" }} onClick={() => setEditing({ type: "group", group: g })}>
                <IconTile name={g.icon} color={g.color} small />
                <span>
                  <span className="t" style={{ display: "block" }}>{g.name}</span>
                  <span className="s" style={{ display: "block" }}>{debt ? "빚 · " : ""}{list.filter((a) => !a.hidden).length}개</span>
                </span>
                <span className={`amt num${debt && sum > 0 ? " danger" : ""}`}>{won(sum)}원</span>
              </button>
              {list.map((a) => {
                const shown = debt ? owed(a.balance) : a.balance;
                // 빚은 남은 금액이 있으면 빨강, 자산은 마이너스일 때 빨강
                const warn = debt ? shown > 0 : shown < 0;
                return (
                  <button key={a.id} type="button" className="ag-item" style={a.hidden ? { opacity: .45 } : undefined} onClick={() => setEditing({ type: "account", groupId: g.id, acc: a })}>
                    <span className="main">
                      <span className="t" style={{ display: "block" }}>{a.name}</span>
                      {(a.memo || a.hidden) && <span className="s" style={{ display: "block" }}>{a.hidden ? "숨김" : a.memo}</span>}
                    </span>
                    <span className={`v num${warn ? " danger" : ""}`}>{won(shown)}원</span>
                  </button>
                );
              })}
              <button type="button" className="ag-add" onClick={() => setEditing({ type: "account", groupId: g.id })}><Icon name="plus" />{g.name} 추가</button>
            </section>
          );
        })}
      </div>

      <div className="narrow-center">
        <button type="button" className="btn l soft" onClick={() => setEditing({ type: "group" })}><Icon name="folder-plus" />새 그룹 만들기</button>
        <p className="cap-s center" style={{ marginTop: 10, lineHeight: 1.6 }}>
          연금, 코인처럼 이름을 직접 정할 수 있어요. 그룹도 자산도 개수 제한이 없어요.<br />
          빚은 그룹을 만들 때 &apos;부채&apos;로 고르면 순자산에서 빼요.
        </p>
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
  const group = groups.find((g) => g.id === gid);
  const debt = group?.kind === "debt";
  const [amount, setAmount] = useState(acc ? Math.abs(acc.balance) : 0);
  const [hidden, setHidden] = useState(acc?.hidden ?? false);
  const { run, busy } = useBusy();
  const toast = useToast();
  const gName = group?.name ?? "자산";

  async function save() {
    if (!name.trim()) { toast("이름을 적어 주세요"); return; }
    // 잔액을 고치면 지난 기록은 그대로 두고 시작 금액만 맞춘다
    const target = debt ? -amount : amount;
    const opening = acc ? acc.opening_balance + (target - acc.balance) : target;
    const ok = await run(() => saveAccount({ id: acc?.id, group_id: gid, name: name.trim(), memo: memo.trim() || null, opening_balance: opening, hidden }));
    if (ok) { toast(acc ? "저장했어요" : `${josa(name.trim(), "을", "를")} 추가했어요`); onDone(); }
  }

  return (
    <div>
      <p className="mid">{acc ? `${acc.name} 고치기` : debt ? "빚 추가" : "자산 추가"}</p>
      <p className="lbl">어느 그룹에 넣을까요?</p>
      <div className="chips wrap">
        {groups.map((g) => (
          <button key={g.id} type="button" className={`chip soft${g.id === gid ? " on" : ""}`} onClick={() => setGid(g.id)}>
            {g.name}{g.kind === "debt" ? " (빚)" : ""}
          </button>
        ))}
      </div>
      <label className="lbl" htmlFor="acc-name">이름</label>
      <input id="acc-name" className="input" value={name} maxLength={20} onChange={(e) => setName(e.target.value)} placeholder={debt ? "예: 학자금 대출" : "예: 청년도약계좌"} autoFocus={!acc} />
      <label className="lbl" htmlFor="acc-bal">{debt ? "지금 남은 빚" : "지금 들어 있는 돈"}</label>
      <input id="acc-bal" className="input num" inputMode="numeric" value={amount ? won(amount) : ""} placeholder="0"
        onChange={(e) => setAmount(Math.min(onlyDigits(e.target.value), 99_999_999_999))} />
      {debt && <p className="cap-s" style={{ marginTop: 8, lineHeight: 1.55 }}>통장에서 이 계좌로 이체를 기록하면 갚은 만큼 빚이 줄어요.</p>}
      <label className="lbl" htmlFor="acc-memo">메모 <span style={{ color: "var(--ink3)" }}>(안 적어도 돼요)</span></label>
      <input id="acc-memo" className="input" value={memo} maxLength={40} onChange={(e) => setMemo(e.target.value)} placeholder={debt ? "예: 2029년 3월까지" : "예: 2028년 6월 만기"} />
      {acc && (
        <div className="row" style={{ paddingTop: 16 }}>
          <span className="main"><span className="t" style={{ fontSize: 15 }}>숨기기</span><span className="s">다 갚았거나 해지했을 때. 지난 기록은 남아요</span></span>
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
  const [kind, setKind] = useState<"asset" | "debt">(group?.kind ?? "asset");
  const [icon, setIcon] = useState(group?.icon ?? "wallet");
  const [color, setColor] = useState(group?.color ?? PICKABLE_COLORS[1]);
  const { run, busy } = useBusy();
  const toast = useToast();

  async function save() {
    if (!name.trim()) { toast("이름을 적어 주세요"); return; }
    const ok = await run(() => saveGroup({ id: group?.id, name: name.trim(), kind, icon, color, ...(group ? {} : { sort: count + 1 }) }));
    if (ok) { toast(group ? "저장했어요" : `${name.trim()} 그룹을 만들었어요`); onDone(); }
  }

  return (
    <div>
      <p className="mid">{group ? `${group.name} 그룹 고치기` : "새 그룹"}</p>
      <p className="lbl">무엇인가요?</p>
      <Seg value={kind} onChange={setKind} options={[["asset", "자산"], ["debt", "부채"]]} />
      <p className="cap-s" style={{ marginTop: 8 }}>
        {kind === "asset" ? "통장, 적금, 주식처럼 가진 돈이에요." : "대출, 할부처럼 갚아야 할 돈이에요. 순자산에서 빼요."}
      </p>
      <label className="lbl" htmlFor="grp-name">이름</label>
      <input id="grp-name" className="input" value={name} maxLength={12} onChange={(e) => setName(e.target.value)} placeholder={kind === "asset" ? "예: 연금" : "예: 대출"} autoFocus={!group} />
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
