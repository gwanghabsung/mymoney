"use client";

import { useState } from "react";
import { sb } from "@/lib/supabase";

export function Login() {
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; info?: boolean } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setMsg(null);
    const auth = sb().auth;
    const { data, error } =
      mode === "in" ? await auth.signInWithPassword({ email, password: pw }) : await auth.signUp({ email, password: pw });
    setBusy(false);
    if (error) {
      setMsg({ text: mode === "in" ? "이메일이나 비밀번호가 맞지 않아요." : `계정을 만들지 못했어요. ${error.message}` });
      return;
    }
    if (mode === "up" && !data.session) setMsg({ text: "메일함에서 확인 링크를 누른 뒤 [이미 계정이 있어요]로 로그인해 주세요.", info: true });
  }

  return (
    <form className="login" onSubmit={submit}>
      <h1 style={{ whiteSpace: "pre-line" }}>{mode === "in" ? "가계부에\n로그인할게요" : "처음이면\n계정을 만들어요"}</h1>
      <p className="cap" style={{ marginTop: 8 }}>
        {mode === "in" ? "한 번 로그인하면 이 기기에서 계속 열려요." : "나만 쓰는 가계부예요. 만든 뒤 Supabase에서 새 가입을 꺼 두세요."}
      </p>
      <label className="lbl" htmlFor="email">이메일</label>
      <input id="email" className="input" type="email" autoComplete="email" inputMode="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      <label className="lbl" htmlFor="pw">비밀번호</label>
      <input id="pw" className="input" type="password" autoComplete={mode === "in" ? "current-password" : "new-password"} minLength={6} required value={pw} onChange={(e) => setPw(e.target.value)} />
      {msg && <p className={msg.info ? "cap" : "err"} style={msg.info ? { marginTop: 12, lineHeight: 1.6 } : undefined} role={msg.info ? "status" : "alert"}>{msg.text}</p>}
      <button className="btn primary" type="submit" style={{ marginTop: 24 }} disabled={busy}>
        {busy ? "확인하고 있어요" : mode === "in" ? "로그인하기" : "계정 만들기"}
      </button>
      <button type="button" className="btn l" style={{ marginTop: 8, color: "var(--ink3)" }} onClick={() => { setMode(mode === "in" ? "up" : "in"); setMsg(null); }}>
        {mode === "in" ? "처음이에요" : "이미 계정이 있어요"}
      </button>
    </form>
  );
}
