import { adminDb, json } from "@/lib/server/push";
import { runRecurring } from "@/lib/server/recurring";

/** 매일 새벽 Supabase(pg_cron)가 부른다. 앱을 안 열어도 정기지출이 기록된다. */
export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("x-cron-secret") !== secret) return json({ error: "권한 없음" }, 401);
  const db = adminDb();
  if (!db) return json({ error: "SUPABASE_SECRET_KEY 가 없어요" }, 503);

  const { data: users, error } = await db.from("recurring_rules").select("user_id").eq("active", true);
  if (error) return json({ error: error.message }, 500);

  let made = 0, pending = 0;
  for (const uid of new Set((users ?? []).map((u) => u.user_id as string))) {
    try {
      const r = await runRecurring(db, uid);
      made += r.made; pending += r.pending;
    } catch (e) {
      console.error("recurring", uid, (e as Error).message);
    }
  }
  return json({ made, pending });
}
