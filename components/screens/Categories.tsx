"use client";

import { useState } from "react";
import { countTxOfCategory, deleteCategory, reorderCategories, saveCategory, useCategories } from "@/lib/data";
import { josa } from "@/lib/format";
import type { Category, CatKind } from "@/lib/types";
import { Icon, IconTile, PICKABLE_COLORS, PICKABLE_ICONS } from "../Icon";
import { Seg, Sheet, Switch, useBusy, useToast } from "../ui";
import { BackBar } from "./Settings";

type Editing = { kind: CatKind; cat?: Category } | null;

export function Categories() {
  const [kind, setKind] = useState<CatKind>("expense");
  const [editing, setEditing] = useState<Editing>(null);
  const [sorting, setSorting] = useState(false);
  const { data: cats } = useCategories();
  const toast = useToast();

  const tops = (cats ?? []).filter((c) => c.kind === kind && !c.parent_id)
    .sort((a, b) => Number(a.hidden) - Number(b.hidden) || a.sort - b.sort || a.name.localeCompare(b.name));
  const movable = tops.filter((c) => !c.hidden).length;

  function move(i: number, d: -1 | 1) {
    const next = tops.map((c) => c.id);
    [next[i], next[i + d]] = [next[i + d], next[i]];
    reorderCategories(next).catch(() => toast("순서를 저장하지 못했어요"));
  }

  return (
    <main className="page">
      <BackBar title="카테고리" href="/settings" right={
        movable > 1 ? (
          <button type="button" className="btn m tint" onClick={() => setSorting((v) => !v)}>
            {sorting ? "다 됐어요" : "순서 바꾸기"}
          </button>
        ) : undefined
      } />
      <Seg value={kind} onChange={(k) => { setKind(k); setSorting(false); }} options={[["expense", "지출"], ["income", "수입"]]} />
      <section className="set" style={{ marginTop: 14 }}>
        {tops.map((c, i) => {
          const subs = (cats ?? []).filter((s) => s.parent_id === c.id && !s.hidden);
          const sub = [c.is_fixed && "고정비", subs.length && `세부 ${subs.length}개`, c.hidden && "숨김"].filter(Boolean).join(" · ");
          const inner = (
            <>
              <IconTile name={c.icon} color={c.color} small />
              <span className="main"><span className="t">{c.name}</span>{sub && <span className="s">{sub}</span>}</span>
            </>
          );
          if (sorting) {
            return (
              <div key={c.id} className="row" style={c.hidden ? { opacity: .5 } : undefined}>
                {inner}
                {!c.hidden && (
                  <span className="sort-btns">
                    <button type="button" aria-label={`${c.name} 위로`} disabled={i === 0} onClick={() => move(i, -1)}><Icon name="arrow-up" /></button>
                    <button type="button" aria-label={`${c.name} 아래로`} disabled={i >= movable - 1} onClick={() => move(i, 1)}><Icon name="arrow-down" /></button>
                  </span>
                )}
              </div>
            );
          }
          return (
            <button key={c.id} type="button" className="row" style={c.hidden ? { opacity: .5 } : undefined} onClick={() => setEditing({ kind, cat: c })}>
              {inner}
              <Icon name="chevron-right" className="chev" />
            </button>
          );
        })}
      </section>

      {sorting ? (
        <p className="cap-s center" style={{ marginTop: 14, lineHeight: 1.6 }}>
          화살표로 자리를 바꿔요. 여기 차례대로 기록할 때 보여요.<br />숨긴 카테고리는 늘 맨 뒤에 둬요.
        </p>
      ) : (
        <>
          <button type="button" className="btn primary" style={{ marginTop: 16 }} onClick={() => setEditing({ kind })}>
            <Icon name="plus" />새 카테고리 만들기
          </button>
          <p className="cap-s center" style={{ marginTop: 10 }}>개수 제한 없이 만들 수 있어요. 지운 대신 숨기면 지난 기록은 그대로 남아요.</p>
        </>
      )}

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

/** 세부 카테고리: 칩을 누르면 이름 고치기·순서 바꾸기·숨기기·지우기, [+ 추가]로 새로 */
function SubEditor({ parent, all }: { parent: Category; all: Category[] }) {
  const subs = all.filter((s) => s.parent_id === parent.id)
    .sort((a, b) => Number(a.hidden) - Number(b.hidden) || a.sort - b.sort || a.name.localeCompare(b.name));
  const [target, setTarget] = useState<Category | "new" | null>(null);
  const [text, setText] = useState("");
  const [del, setDel] = useState<number | null>(null);
  const { run, busy } = useBusy();
  const toast = useToast();
  const movable = subs.filter((s) => !s.hidden).length;
  const at = target && target !== "new" ? subs.findIndex((s) => s.id === target.id) : -1;

  function pick(t: Category | "new") {
    setTarget(t);
    setText(t === "new" ? "" : t.name);
    setDel(null);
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

  function move(d: -1 | 1) {
    const next = subs.map((s) => s.id);
    [next[at], next[at + d]] = [next[at + d], next[at]];
    reorderCategories(next).catch(() => toast("순서를 저장하지 못했어요"));
  }

  async function remove() {
    const t = target as Category;
    if (del === null) {
      await run(async () => setDel(await countTxOfCategory(t.id)), "확인하지 못했어요");
      return;
    }
    const ok = await run(() => deleteCategory(t.id, parent.id), "지우지 못했어요");
    if (ok) { toast(del > 0 ? `지웠어요. 기록 ${del}건은 ${parent.name}에 남아요` : "지웠어요"); setTarget(null); setDel(null); }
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
        <div className="sub-edit">
          <div style={{ display: "flex", gap: 8 }}>
            <input className="input" style={{ height: 48 }} value={text} maxLength={12} onChange={(e) => setText(e.target.value)} placeholder="예: 외식" autoFocus aria-label="세부 카테고리 이름" />
            <button type="button" className="btn m primary" style={{ height: 48 }} onClick={() => save()} disabled={busy}>{target === "new" ? "추가" : "저장"}</button>
          </div>
          {target !== "new" && (
            <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
              {!target.hidden && movable > 1 && (
                <span className="sort-btns">
                  <button type="button" aria-label="앞으로" disabled={at <= 0} onClick={() => move(-1)}><Icon name="chevron-left" /></button>
                  <button type="button" aria-label="뒤로" disabled={at >= movable - 1} onClick={() => move(1)}><Icon name="chevron-right" /></button>
                </span>
              )}
              <button type="button" className="btn m soft" onClick={() => save(!target.hidden)} disabled={busy}>{target.hidden ? "다시 보이기" : "숨기기"}</button>
              <button type="button" className="btn m danger" onClick={remove} disabled={busy}>
                <Icon name="trash-2" />{del === null ? "지우기" : "정말 지울게요"}
              </button>
            </div>
          )}
          {del !== null && (
            <p className="cap-s" style={{ marginTop: 8, lineHeight: 1.55 }}>
              {del > 0 ? `이 세부로 적어 둔 기록 ${del}건은 ${josa(parent.name, "으로", "로")} 옮기고 지워요.` : "적어 둔 기록이 없어서 그냥 지워요."}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
