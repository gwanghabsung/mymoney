import { adminDb, json, kstNow, pushReady, sendToSubs } from "@/lib/server/push";

/**
 * 매시 정각에 Supabase(pg_cron)가 부른다. 지금 한국 시각이 사용자가 정한 시각이고
 * 오늘 적어 둔 기록이 하나도 없을 때만 알림을 보낸다.
 * 머리글 x-cron-secret 이 CRON_SECRET 과 같아야 한다.
 */
export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("x-cron-secret") !== secret) return json({ error: "권한 없음" }, 401);
  const db = adminDb();
  if (!db) return json({ error: "SUPABASE_SECRET_KEY 가 없어요" }, 503);
  if (!pushReady()) return json({ error: "알림 키(VAPID)가 없어요" }, 503);

  const now = kstNow();
  const { data: users, error } = await db.from("settings").select("user_id").eq("nightly_reminder", true).eq("reminder_hour", now.hour);
  if (error) return json({ error: error.message }, 500);

  let sent = 0;
  let skipped = 0;
  for (const u of users ?? []) {
    const [{ count }, { data: subs }] = await Promise.all([
      db.from("transactions").select("id", { count: "exact", head: true }).eq("user_id", u.user_id)
        .gte("occurred_at", now.dayStart).lt("occurred_at", now.dayEnd),
      db.from("push_subs").select("id, endpoint, p256dh, auth").eq("user_id", u.user_id),
    ]);
    // 오늘 이미 적었으면 굳이 부르지 않는다
    if ((count ?? 0) > 0) { skipped += 1; continue; }
    sent += await sendToSubs(db, subs ?? [], {
      title: "오늘 가계부를 아직 안 썼어요",
      body: "쓴 돈이 있으면 잊기 전에 적어 두세요. 없었다면 그대로 두면 돼요.",
      tag: "nightly",
      url: "/",
    });
  }
  return json({ hour: now.hour, users: users?.length ?? 0, sent, skipped });
}
