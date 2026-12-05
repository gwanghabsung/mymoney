"use client";

import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { SWRConfig, mutate } from "swr";
import { ReadyContext } from "@/lib/ready";
import { sb } from "@/lib/supabase";
import { callApi, registerSW } from "@/lib/push-client";
import { ToastProvider } from "./ui";
import { TxSheetProvider } from "./TxSheet";
import { TabBar } from "./TabBar";
import { Login } from "./Login";

/**
 * 틀(탭 바)은 미리 그려 두고, 화면 내용은 각 page 의 ClientOnly 안에서 기기에서 그린다. 데이터는 로그인과 기본값 준비가 끝난 뒤에만 부른다.
 * 로그인 전이면 로그인 화면을 맨 위에 덮는다.
 */
const seedKey = (id: string) => `seeded-${id}`;
const ranKey = (id: string) => `recurring-ran-${id}`;
const readFlag = (k: string) => { try { return localStorage.getItem(k) ?? ""; } catch { return ""; } };
const writeFlag = (k: string, v = "1") => { try { localStorage.setItem(k, v); } catch { /* 못 적어도 괜찮음 */ } };
/** 오늘 한국 날짜 */
const kstDay = () => new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);

export function AppShell({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [seededFor, setSeededFor] = useState<string | null>(null);

  // 알림을 받으려면 서비스 워커가 있어야 한다 (설치형 앱에서 푸시 수신).
  // 첫 화면을 그리는 길을 막지 않게 한가할 때 등록한다
  useEffect(() => {
    const idle = typeof window.requestIdleCallback === "function" ? window.requestIdleCallback : null;
    const id = idle ? idle(() => registerSW(), { timeout: 3000 }) : window.setTimeout(registerSW, 800);
    return () => { if (idle) window.cancelIdleCallback(id as number); else clearTimeout(id as number); };
  }, []);

  // 사파리는 viewport 만으로 손가락 확대를 막지 않는다. 제스처를 직접 막는다
  useEffect(() => {
    const stop = (e: Event) => e.preventDefault();
    for (const name of ["gesturestart", "gesturechange", "gestureend"]) {
      document.addEventListener(name, stop, { passive: false });
    }
    return () => {
      for (const name of ["gesturestart", "gesturechange", "gestureend"]) document.removeEventListener(name, stop);
    };
  }, []);

  useEffect(() => {
    const auth = sb().auth;
    auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  // 처음 로그인하면 기본 카테고리·자산 그룹을 만든다 (이미 있으면 아무것도 안 함)
  // 한 번 만들고 나면 기기에 적어 두고, 다음부터는 이 왕복을 기다리지 않는다
  const userId = session?.user.id ?? null;
  useEffect(() => {
    if (!userId) return;
    let alive = true;
    const done = () => { if (alive) setSeededFor(userId); };
    if (readFlag(seedKey(userId))) {
      Promise.resolve().then(done);
    } else {
      sb().rpc("seed_my_defaults").then(({ error }) => {
        if (error) console.error(error);
        else writeFlag(seedKey(userId));
        // 실패해도 화면은 열어 준다. 다음에 다시 해 본다
        done();
      });
    }
    return () => { alive = false; };
  }, [userId]);

  const ready = !!userId && seededFor === userId;

  // 앱을 열 때 밀린 정기지출을 채운다 (예약 작업을 안 걸어 뒀어도 기록되게).
  // 날짜가 바뀌어야 새로 생기므로 하루에 한 번이면 되고, 첫 화면이 다 그려진 뒤에 한다
  useEffect(() => {
    if (!ready || !userId) return;
    const key = ranKey(userId);
    if (readFlag(key) === kstDay()) return;
    const go = () => {
      writeFlag(key, kstDay());
      callApi("/api/recurring/run")
        .then(() => mutate((key2) => Array.isArray(key2) && ["tx", "totals", "accounts", "inbox", "inbox-count"].includes(key2[0] as string)))
        .catch((e) => { writeFlag(key, ""); console.warn("recurring", e); });
    };
    const idle = typeof window.requestIdleCallback === "function" ? window.requestIdleCallback : null;
    const id = idle ? idle(go, { timeout: 4000 }) : window.setTimeout(go, 1200);
    return () => { if (idle) window.cancelIdleCallback(id as number); else clearTimeout(id as number); };
  }, [ready, userId]);

  // 불러오기가 실패하면 화면이 계속 로딩처럼 보이지 않게 위에 이유를 띄운다
  // 어느 요청이 실패했는지까지 기억한다. 다른 요청이 성공했다고 지우면 안 된다
  const [loadError, setLoadError] = useState<{ key: string; msg: string } | null>(null);

  return (
    <ReadyContext value={ready}>
      <SWRConfig
        value={{
          revalidateOnFocus: true, focusThrottleInterval: 30000,
          dedupingInterval: 2000, keepPreviousData: true,
          onError: (e: unknown, key: string) =>
            setLoadError({ key, msg: e instanceof Error ? e.message : String(e) }),
          onSuccess: (_d: unknown, key: string) => setLoadError((cur) => (cur?.key === key ? null : cur)),
        }}
      >
        <ToastProvider>
          <TxSheetProvider>
            {loadError && session && (
              <div className="load-error" role="alert">
                <p className="t">데이터를 불러오지 못했어요</p>
                <p className="s">{explain(loadError.msg)}</p>
                <button type="button" className="btn m tint" onClick={() => { setLoadError(null); mutate(() => true); }}>다시 불러오기</button>
              </div>
            )}
            <div className="app">{children}</div>
            <TabBar />
            {session === null && <div className="login-cover"><Login /></div>}
          </TxSheetProvider>
        </ToastProvider>
      </SWRConfig>
    </ReadyContext>
  );
}

function explain(msg: string) {
  if (/permission denied/i.test(msg)) return "Supabase 표 권한이 없어요. SQL Editor 에서 supabase/migrations/0002_grants.sql 을 실행해 주세요.";
  // 칸 하나가 없는 것과 표가 통째로 없는 것은 할 일이 다르다
  const col = msg.match(/column ([\w.]+) does not exist/i);
  if (col) return `Supabase 에 ${col[1]} 칸이 없어요. SQL Editor 에서 supabase/migrations 의 최신 파일까지 차례로 실행해 주세요.`;
  if (/does not exist|Could not find/i.test(msg)) return "Supabase 에 표가 없어요. SQL Editor 에서 0001_init.sql 부터 실행해 주세요.";
  if (/Failed to fetch|NetworkError/i.test(msg)) return "인터넷 연결을 확인해 주세요.";
  return msg;
}
