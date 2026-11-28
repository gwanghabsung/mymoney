"use client";

import { useState } from "react";
import { saveCategory, useCategories } from "@/lib/data";
import type { Category, CatKind } from "@/lib/types";
import { Icon, IconTile, PICKABLE_COLORS, PICKABLE_ICONS } from "../Icon";
import { Seg, Sheet, Switch, useBusy, useToast } from "../ui";
import { BackBar } from "./Settings";

type Editing = { kind: CatKind; cat?: Category } | null;

export function Categories() {
  const [kind, setKind] = useState<CatKind>("expense");
  const [editing, setEditing] = useState<Editing>(null);
  const { data: cats } = useCategories();
  const tops = (cats ?? []).filter((c) => c.kind === kind && !c.parent_id).sort((a, b) => Number(a.hidden) - Number(b.hidden) || a.sort - b.sort);

  return (
    <main className="page">
      <BackBar title="카테고리" href="/settings" />
      <Seg value={kind} onChange={setKind} options={[["expense", "지출"], ["income", "수입"]]} />
      <section className="set" style={{ marginTop: 14 }}>
        {tops.map((c) => {
          const subs = (cats ?? []).filter((s) => s.parent_id === c.id && !s.hidden);
          const sub = [c.is_fixed && "고정비", subs.length && `세부 ${subs.length}개`, c.hidden && "숨김"].filter(Boolean).join(" · ");
          return (
            <button key={c.id} type="button" className="row" style={c.hidden ? { opacity: .5 } : undefined} onClick={() => setEditing({ kind, cat: c })}>
              <IconTile name={c.icon} color={c.color} small />
              <span className="main"><span className="t">{c.name}</span>{sub && <span className="s">{sub}</span>}</span>
              <Icon name="chevron-right" className="chev" />
            </button>
          );
        })}
      </section>
      <button type="button" className="btn primary" style={{ marginTop: 16 }} onClick={() => setEditing({ kind })}>
        <Icon name="plus" />새 카테고리 만들기
      </button>
      <p className="cap-s center" style={{ marginTop: 10 }}>개수 제한 없이 만들 수 있어요. 지운 대신 숨기면 지난 기록은 그대로 남아요.</p>

      <Sheet open={!!editing} onClose={() => setEditing(null)} label="카테고리">
        {editing && <CategoryForm key={editing.cat?.id ?? "new"} editing={editing} all={cats ?? []} onDone={() => setEditing(null)} />}
      </Sheet>
    </main>
  );
}

function CategoryForm({ editing, all, onDone }: { editing: NonNullable<Editing>; all: Category[]; onDone: () => void }) {
  const c = editing.cat;
  const [name, setName] = useState(c?.name ?? "");
  const [icon, setIcon] = useState(c?.icon ?? "ellipsis");
  const [color, setColor] = useState(c?.color ?? PICKABLE_COLORS[0]);
  const [fixed, setFixed] = useState(c?.is_fixed ?? false);
  const [hidden, setHidden] = useState(c?.hidden ?? false);
  const { run, busy } = useBusy();
  const toast = useToast();
  const siblings = all.filter((x) => x.kind === editing.kind && !x.parent_id);

  async function save() {
    if (!name.trim()) { toast("이름을 적어 주세요"); return; }
    const ok = await run(() =>
      saveCategory({
        id: c?.id, kind: editing.kind, name: name.trim(), icon, color, is_fixed: editing.kind === "expense" && fixed, hidden,
        ...(c ? {} : { sort: Math.max(0, ...siblings.filter((s) => s.sort < 99).map((s) => s.sort)) + 1 }),
      }),
    );
    if (ok) { toast(c ? "저장했어요" : `${name.trim()} 카테고리를 만들었어요`); onDone(); }
  }

  return (
    <div>
      <p className="mid">{c ? `${c.name} 고치기` : "새 카테고리"}</p>
      <label className="lbl" htmlFor="cat-name">이름</label>
      <input id="cat-name" className="input" value={name} maxLength={12} onChange={(e) => setName(e.target.value)} placeholder="예: 헬스장" autoFocus={!c} />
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
      {editing.kind === "expense" && (
        <div className="row" style={{ paddingTop: 18 }}>
          <span className="main"><span className="t" style={{ fontSize: 15 }}>고정비예요</span><span className="s">월세처럼 매달 정해진 돈. 예산 경고에서 빼요</span></span>
          <Switch on={fixed} onChange={setFixed} label="고정비" />
        </div>
      )}
      {c && (
        <>
          <SubEditor parent={c} all={all} />
          <div className="row">
            <span className="main"><span className="t" style={{ fontSize: 15 }}>숨기기</span><span className="s">입력할 때 안 보여요. 지난 기록은 남아요</span></span>
            <Switch on={hidden} onChange={setHidden} label="숨기기" />
          </div>
        </>
      )}
      <button type="button" className="btn primary" style={{ marginTop: 16 }} onClick={save} disabled={busy}>
        {c ? "저장하기" : "카테고리 만들기"}
      </button>
    </div>
  );
}

/** 세부 카테고리: 칩을 누르면 이름 고치기·숨기기, [+ 추가]로 새로 */
function SubEditor({ parent, all }: { parent: Category; all: Category[] }) {
  const subs = all.filter((s) => s.parent_id === parent.id).sort((a, b) => Number(a.hidden) - Number(b.hidden) || a.sort - b.sort);
  const [target, setTarget] = useState<Category | "new" | null>(null);
  const [text, setText] = useState("");
  const { run, busy } = useBusy();
  const toast = useToast();

  function pick(t: Category | "new") {
    setTarget(t);
    setText(t === "new" ? "" : t.name);
  }

  async function save(hide?: boolean) {
    if (!text.trim() && hide === undefined) { toast("이름을 적어 주세요"); return; }
    const ok = await run(() =>
      target === "new"
        ? saveCategory({ kind: parent.kind, parent_id: parent.id, name: text.trim(), icon: parent.icon, color: parent.color, sort: Math.max(0, ...subs.map((s) => s.sort)) + 1 })
        : saveCategory({ id: (target as Category).id, kind: parent.kind, name: text.trim() || (target as Category).name, ...(hide !== undefined ? { hidden: hide } : {}) }),
    );
    if (ok) setTarget(null);
  }

  return (
    <div style={{ marginTop: 18 }}>
      <p className="lbl" style={{ marginTop: 0 }}>세부 카테고리 <span style={{ color: "var(--ink3)" }}>(입력할 때 {parent.name} 아래에 나와요)</span></p>
      <div className="sub-chips">
        {subs.map((s) => (
          <button key={s.id} type="button" className={`chip soft${target !== "new" && target?.id === s.id ? " on" : ""}`} style={s.hidden ? { opacity: .45 } : undefined} onClick={() => pick(s)}>
            {s.name}
          </button>
        ))}
        <button type="button" className={`chip soft${target === "new" ? " on" : ""}`} onClick={() => pick("new")}><Icon name="plus" />추가</button>
      </div>
      {target && (
        <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
          <input className="input" style={{ height: 48 }} value={text} maxLength={12} onChange={(e) => setText(e.target.value)} placeholder="예: 외식" autoFocus aria-label="세부 카테고리 이름" />
          {target !== "new" && (
            <button type="button" className="btn m soft" style={{ height: 48 }} onClick={() => save(!target.hidden)} disabled={busy}>{target.hidden ? "다시 보이기" : "숨기기"}</button>
          )}
          <button type="button" className="btn m primary" style={{ height: 48 }} onClick={() => save()} disabled={busy}>{target === "new" ? "추가" : "저장"}</button>
        </div>
      )}
    </div>
  );
}
