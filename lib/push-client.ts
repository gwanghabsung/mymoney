"use client";

import { sb } from "./supabase";

export const VAPID_PUBLIC = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

export type PushState =
  | "no-key"        // 서버에 알림 키가 아직 없음
  | "unsupported"   // 이 브라우저는 푸시를 못 함
  | "need-install"  // 아이폰인데 홈 화면 앱으로 연 게 아님
  | "denied"        // 사용자가 알림을 막음
  | "off"           // 켤 수 있음
  | "on";           // 이 기기에서 받는 중

export const isIOS = () =>
  typeof navigator !== "undefined" &&
  (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));

export const isStandalone = () =>
  typeof window !== "undefined" &&
  (window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);

export function registerSW() {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
  navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch((e) => console.error("sw", e));
}

export async function pushState(): Promise<PushState> {
  if (!VAPID_PUBLIC) return "no-key";
  if (isIOS() && !isStandalone()) return "need-install";
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return "unsupported";
  if (Notification.permission === "denied") return "denied";
  const reg = await navigator.serviceWorker.getRegistration("/");
  const sub = await reg?.pushManager.getSubscription();
  return sub && Notification.permission === "granted" ? "on" : "off";
}

function keyBytes(base64: string) {
  const pad = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/** 버튼을 누른 그 순간에 불러야 한다 (아이폰은 사용자 동작 없이 권한을 못 물음) */
export async function turnOnPush() {
  const perm = await Notification.requestPermission();
  if (perm !== "granted") throw new Error(perm === "denied" ? "denied" : "dismissed");
  registerSW();
  const reg = await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID_PUBLIC) }));
  const j = sub.toJSON();
  const { error } = await sb().from("push_subs").upsert(
    { endpoint: sub.endpoint, p256dh: j.keys?.p256dh ?? "", auth: j.keys?.auth ?? "" },
    { onConflict: "endpoint" },
  );
  if (error) throw new Error(error.message);
}

export async function turnOffPush() {
  const reg = await navigator.serviceWorker.getRegistration("/");
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  await sb().from("push_subs").delete().eq("endpoint", sub.endpoint);
  await sub.unsubscribe();
}

/** 로그인 토큰을 붙여 우리 서버 API 를 부른다 */
export async function callApi<T = unknown>(path: string, body?: unknown): Promise<T> {
  const { data } = await sb().auth.getSession();
  const token = data.session?.access_token;
  const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const res = await fetch(path, { method: "POST", headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const out = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(out.error ?? `HTTP ${res.status}`);
  return out;
}
