"use client";

import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { SWRConfig } from "swr";
import { ReadyContext } from "@/lib/ready";
import { sb } from "@/lib/supabase";
import { ToastProvider } from "./ui";
import { TxSheetProvider } from "./TxSheet";
import { TabBar } from "./TabBar";
import { Login } from "./Login";

/**
 * 틀(탭 바)은 미리 그려 두고, 화면 내용은 각 page 의 ClientOnly 안에서 기기에서 그린다. 데이터는 로그인과 기본값 준비가 끝난 뒤에만 부른다.
 * 로그인 전이면 로그인 화면을 맨 위에 덮는다.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [seededFor, setSeededFor] = useState<string | null>(null);

  useEffect(() => {
    const auth = sb().auth;
    auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  // 처음 로그인하면 기본 카테고리·자산 그룹을 만든다 (이미 있으면 아무것도 안 함)
  const userId = session?.user.id ?? null;
  useEffect(() => {
    if (!userId) return;
    let alive = true;
    sb().rpc("seed_my_defaults").then(({ error }) => {
      if (error) console.error(error);
      if (alive) setSeededFor(userId);
    });
    return () => { alive = false; };
  }, [userId]);

  const ready = !!userId && seededFor === userId;

  return (
    <ReadyContext value={ready}>
      <SWRConfig value={{ revalidateOnFocus: true, dedupingInterval: 2000, keepPreviousData: true }}>
        <ToastProvider>
          <TxSheetProvider>
            <div className="app">{children}</div>
            <TabBar />
            {session === null && <div className="login-cover"><Login /></div>}
          </TxSheetProvider>
        </ToastProvider>
      </SWRConfig>
    </ReadyContext>
  );
}
