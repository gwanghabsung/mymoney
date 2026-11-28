"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | null = null;

/** 브라우저 전용 Supabase 클라이언트. 로그인 세션은 기기(localStorage)에 남는다. */
export function sb(): SupabaseClient {
  if (client) return client;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY 가 .env.local 에 없어요");
  }
  client = createClient(url, key, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
    // 요청할 때마다 window.fetch 를 찾게 해 둔다 (브라우저에서 응답을 흉내 내 시험할 수 있게)
    global: { fetch: (input, init) => fetch(input, init) },
  });
  return client;
}
