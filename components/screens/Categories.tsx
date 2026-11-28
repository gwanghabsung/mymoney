"use client";

import { useState } from "react";
import {
  countCategoryUse, countTxOfCategory, deleteCategory, reorderCategories, saveCategory, useCategories, useDividendGoal,
} from "@/lib/data";
import { josa } from "@/lib/format";
import type { Category, CatKind } from "@/lib/types";
import { Icon, IconTile, PICKABLE_COLORS } from "../Icon";
import { IconPicker } from "../IconPicker";
import { SortList } from "../SortList";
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

  // 세부 개수를 한 번만 세어 둔다 (줄마다 전체를 다시 훑지 않게)
  const subCount = new Map<string, number>();
  for (const c of cats ?? []) {
    if (!c.parent_id || c.hidden) continue;
    subCount.set(c.parent_id, (subCount.get(c.parent_id) ?? 0) + 1);
  }
  const lineOf = (c: Category) => {
    const n = subCount.get(c.id) ?? 0;
    return [c.is_fixed && "고정비", n > 0 && `세부 ${n}개`, c.hidden && "숨김"].filter(Boolean).join(" · ");
  };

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
        {sorting ? (
          <SortList
            items={tops.map((c) => ({ ...c, fixed: c.hidden }))}
            onDone={(ids) => { reorderCategories(ids).catch(() => toast("순서를 저장하지 못했어요")); }}
          >
            {(c) => {
              const line = lineOf(c);
              return (
                <div className="row">
                  <IconTile name={c.icon} color={c.color} small />
                  <span className="main"><span className="t">{c.name}</span>{line && <span className="s">{line}</span>}</span>
                </div>
              );
            }}
          </SortList>
        ) : tops.map((c) => {
          const line = lineOf(c);
          return (
            <button key={c.id} type="button" className="row" style={c.hidden ? { opacity: .5 } : undefined} onClick={() => setEditing({ kind, cat: c })}>
              <IconTile name={c.icon} color={c.color} small />
              <span className="main"><span className="t">{c.name}</span>{line && <span className="s">{line}</span>}</span>
              <Icon name="chevron-right" className="chev" />
            </button>
          );
        })}
      </section>

      {sorting ? (
        <p className="cap-s center" style={{ marginTop: 14, lineHeight: 1.6 }}>
    손잡이를 잡고 끌어 자리를 바꿔요. 여기 차례대로 기록할 때 보여요.<br />숨긴 카테고리는 늘 맨 뒤에 둬요.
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
      <IconPicker value={icon} color={color} onChange={setIcon} />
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

      {c && <DeleteBox cat={c} all={all} onDone={onDone} />}
    </div>
  );
}

/** 큰 카테고리 지우기. 적어 둔 기록은 다른 카테고리로 옮겨 남긴다 */
function DeleteBox({ cat, all, onDone }: { cat: Category; all: Category[]; onDone: () => void }) {
  const { data: goal } = useDividendGoal();
  const [open, setOpen] = useState(false);
  const [use, setUse] = useState<{ tx: number; rules: number } | null>(null);
  const [moveTo, setMoveTo] = useState<string | null>(null);
  const { run, busy } = useBusy();
  const toast = useToast();

  const subs = all.filter((s) => s.parent_id === cat.id);
  const others = all.filter((x) => x.kind === cat.kind && !x.parent_id && x.id !== cat.id);
  const left = (use?.tx ?? 0) + (use?.rules ?? 0);
  const parts = [
    use && use.tx > 0 ? `적어 둔 기록 ${use.tx}건` : "",
    use && use.rules > 0 ? `정기지출 ${use.rules}개` : "",
  ].filter(Boolean);
  const isDivCat = !!goal?.category_id && goal.category_id === cat.id;

  async function look() {
    const ok = await run(async () => {
      const got = await countCategoryUse([cat.id, ...subs.map((s) => s.id)]);
      setUse(got);
      setMoveTo(got.tx + got.rules > 0 ? others.find((x) => x.name === "기타" && !x.hidden)?.id ?? null : null);
    }, "확인하지 못했어요");
    if (ok) setOpen(true);
  }

  async function remove() {
    if (left > 0 && !moveTo) { toast("옮길 곳을 골라 주세요"); return; }
    const ok = await run(() => deleteCategory(cat.id, moveTo, subs.map((s) => s.id)), "지우지 못했어요");
    if (ok) {
      const to = others.find((x) => x.id === moveTo);
      toast(to ? `지웠어요. 기록은 ${josa(to.name, "으로", "로")} 옮겼어요` : "지웠어요");
      onDone();
    }
  }

  if (!open) {
    return (
      <button type="button" className="btn l soft" style={{ marginTop: 12 }} onClick={look} disabled={busy}>
        <Icon name="trash-2" />이 카테고리 지우기
      </button>
    );
  }

  return (
    <div className="sub-edit" style={{ marginTop: 12 }}>
      <p style={{ fontSize: 15, fontWeight: 700 }}>{josa(cat.name, "을", "를")} 지울까요?</p>

      {left > 0 ? (
        others.length ? (
          <>
            <p className="cap-s" style={{ margin: "8px 0 10px", lineHeight: 1.6 }}>
              {josa(parts.join(", "), "이", "가")} 있어요. 지우지 않고 어디로 옮길까요?
            </p>
            <div className="chips wrap">
              {others.map((o) => (
                <button key={o.id} type="button" className={`chip soft${moveTo === o.id ? " on" : ""}`}
                  aria-pressed={moveTo === o.id} onClick={() => setMoveTo(o.id)}>
                  {o.name}{o.hidden ? " (숨김)" : ""}
                </button>
              ))}
            </div>
          </>
        ) : (
          <p className="cap-s" style={{ margin: "8px 0 0", lineHeight: 1.6 }}>
            기록 {use!.tx}건을 옮길 다른 카테고리가 없어요. 카테고리를 하나 먼저 만들어 주세요.
          </p>
        )
      ) : (
        <p className="cap-s" style={{ margin: "8px 0 0", lineHeight: 1.6 }}>적어 둔 기록이 없어서 그냥 지워요.</p>
      )}

      <p className="cap-s" style={{ marginTop: 10, lineHeight: 1.6 }}>
        {subs.length > 0 && <>세부 카테고리 {subs.length}개도 함께 지워요. </>}
        정해 둔 예산도 같이 지워져요. 되돌릴 수 없어요.
      </p>
      {isDivCat && (
        <p className="cap-s" style={{ marginTop: 6, lineHeight: 1.6, color: "var(--warn)" }}>
          배당 탭에서 쓰는 카테고리예요. 지우면 배당 목표에서 다시 골라야 해요.
        </p>
      )}

      <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
        <button type="button" className="btn l soft" style={{ flex: 1 }} onClick={() => setOpen(false)} disabled={busy}>그만두기</button>
        <button type="button" className="btn l danger" style={{ flex: 1 }} onClick={remove} disabled={busy || (left > 0 && !others.length)}>
          <Icon name="trash-2" />정말 지우기
        </button>
      </div>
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
