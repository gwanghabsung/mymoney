import { makeReport } from "@/lib/server/make-report";
import { addMonths } from "@/lib/server/report";
import { adminDb, json, kstNow, pushReady, sendToSubs } from "@/lib/server/push";

/** 여러 사람 리포트를 이어서 쓴다. 기본 제한으로는 중간에 끊긴다 */
export const maxDuration = 300;

/**
 * 매월 1일 아침에 Supabase(pg_cron)가 부른다. 지난달 리포트를 만들고 알림을 보낸다.
 * 이미 있으면 건너뛴다. 한 사람이라도 실패해도 나머지는 계속한다.
 */
export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("x-cron-secret") !== secret) return json({ error: "권한 없음" }, 401);
  const db = adminDb();
  if (!db) return json({ error: "SUPABASE_SECRET_KEY 가 없어요" }, 503);

  const month = addMonths(kstNow().month, -1);
  const { data: rows, error } = await db.from("settings").select("user_id, report_alert");
  if (error) return json({ error: error.message }, 500);

  let made = 0;
  const failed: string[] = [];
  for (const row of rows ?? []) {
    const userId = row.user_id as string;
    try {
      const { data: has } = await db.from("reports").select("id").eq("user_id", userId).eq("month", month).maybeSingle();
      if (has) continue;
      const r = await makeReport(db, userId, month, {});
      made++;
      if (row.report_alert !== false && pushReady()) {
        const { data: subs } = await db.from("push_subs").select("id, endpoint, p256dh, auth").eq("user_id", userId);
        await sendToSubs(db, subs ?? [], {
          title: `${Number(month.slice(5))}월 리포트가 나왔어요`,
          body: `이번 달 성적은 '${r.grade}'예요. 눌러서 확인해 주세요.`,
          tag: "report",
          url: `/report/${month}`,
        });
      }
    } catch (e) {
      failed.push(`${userId}: ${(e as Error).message}`);
    }
  }
  return json({ month, made, failed });
}
