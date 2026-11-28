// 서버에서만 쓰는 코드 (Route Handler 에서 import). 비밀 키를 다룬다.
import webpush from "web-push";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const PUBLISHABLE = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;

export type Payload = { title: string; body: string; url?: string; tag?: string };
type Sub = { id: string; endpoint: string; p256dh: string; auth: string };

export const pushReady = () => !!(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);

function vapid() {
  const subject =
    process.env.VAPID_SUBJECT ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "mailto:noreply@example.com");
  webpush.setVapidDetails(subject, process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!, process.env.VAPID_PRIVATE_KEY!);
}

/** 구독한 기기 모두에 보낸다. 끊긴 구독(404/410)은 지운다. */
export async function sendToSubs(db: SupabaseClient, subs: Sub[], payload: Payload) {
  if (!pushReady() || !subs.length) return 0;
  vapid();
  let sent = 0;
  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload), {
          TTL: 60 * 60 * 6,
        });
        sent++;
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) await db.from("push_subs").delete().eq("id", s.id);
        else console.error("push failed", code, (e as Error).message);
      }
    }),
  );
  return sent;
}

/** 요청한 사람의 로그인 토큰으로 만든 클라이언트. RLS 가 그대로 걸려 그 사람 데이터만 보인다. */
export async function authed(req: Request) {
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const db = createClient(URL_, PUBLISHABLE, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user) return null;
  return { db, userId: data.user.id };
}

/** 예약 작업용: 모든 사용자를 볼 수 있는 키. 서버 환경 변수에만 둔다. */
export function adminDb() {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) return null;
  return createClient(URL_, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

// ───────── 한국 시간 ─────────
const KST = 9 * 60 * 60 * 1000;
export function kstNow() {
  const k = new Date(Date.now() + KST);
  const y = k.getUTCFullYear(), m = k.getUTCMonth() + 1, d = k.getUTCDate(), h = k.getUTCHours();
  const month = `${y}-${String(m).padStart(2, "0")}`;
  const monthStart = new Date(Date.UTC(y, m - 1, 1) - KST).toISOString();
  const monthEnd = new Date(Date.UTC(y, m, 1) - KST).toISOString();
  const dayStart = new Date(Date.UTC(y, m - 1, d) - KST).toISOString();
  const dayEnd = new Date(Date.UTC(y, m - 1, d + 1) - KST).toISOString();
  const daysLeft = new Date(Date.UTC(y, m, 0)).getUTCDate() - d + 1;
  return { month, monthStart, monthEnd, dayStart, dayEnd, hour: h, daysLeft };
}

export const json = (body: unknown, status = 200) => Response.json(body, { status });
