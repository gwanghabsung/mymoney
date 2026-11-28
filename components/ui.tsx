"use client";

import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";

// ───────── 아래에서 올라오는 시트 ─────────
export function Sheet({ open, onClose, children, label }: { open: boolean; onClose: () => void; children: React.ReactNode; label: string }) {
  // 다른 탭으로 가서 화면이 숨겨지면 닫는다 (Next 의 Activity 가 상태를 남겨 두기 때문)
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; });
  useLayoutEffect(() => () => closeRef.current(), []);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <>
      <div className="dim" onClick={onClose} />
      <div className="sheet" role="dialog" aria-modal="true" aria-label={label}>
        <div className="handle" />
        {children}
      </div>
    </>
  );
}

// ───────── 한 줄 안내 (3초 뒤 닫힘) ─────────
const ToastCtx = createContext<(msg: string) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [msg, setMsg] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = useCallback((m: string) => {
    setMsg(m);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setMsg(null), 3000);
  }, []);
  return (
    <ToastCtx.Provider value={show}>
      {children}
      {msg && <div className="toast" role="status">{msg}</div>}
    </ToastCtx.Provider>
  );
}

// ───────── 작은 부품 ─────────
export function Seg<T extends string>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="seg" role="tablist">
      {options.map(([v, label]) => (
        <button key={v} type="button" role="tab" aria-selected={v === value} className={v === value ? "on" : ""} onClick={() => onChange(v)}>
          {label}
        </button>
      ))}
    </div>
  );
}

export function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} className={`sw${on ? " on" : ""}`} onClick={() => onChange(!on)} />;
}

export const level = (pct: number) => (pct >= 90 ? "danger" : pct >= 75 ? "warn" : "");

export function Bar({ pct, lv, thin }: { pct: number; lv?: string; thin?: boolean }) {
  return (
    <div className={`bar${thin ? " thin" : ""}${lv ? ` lv-${lv}` : ""}`}>
      <i style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
    </div>
  );
}

export function Skeleton({ h = 120 }: { h?: number }) {
  return <div className="skel" style={{ height: h, marginBottom: 12, borderRadius: 24 }} />;
}

/** 저장 중 다시 누르면 한 줄 안내만 띄우고 요청을 두 번 보내지 않는다 */
export function useBusy() {
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const run = useCallback(
    async (fn: () => Promise<void>, errMsg = "저장하지 못했어요. 다시 해 주세요.") => {
      if (busy) { toast("잠시만 기다려 주세요"); return false; }
      setBusy(true);
      try { await fn(); return true; }
      catch (e) { console.error(e); toast(errMsg); return false; }
      finally { setBusy(false); }
    },
    [busy, toast],
  );
  return { busy, run };
}
