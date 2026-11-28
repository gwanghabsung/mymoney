import { authed, json } from "@/lib/server/push";
import { runRecurring } from "@/lib/server/recurring";

/** 앱을 열 때 부른다. 예약 작업을 안 걸어 둬도 밀린 정기지출이 채워진다. */
export async function POST(req: Request) {
  const me = await authed(req);
  if (!me) return json({ error: "로그인이 필요해요" }, 401);
  try {
    return json(await runRecurring(me.db, me.userId));
  } catch (e) {
    return json({ error: (e as Error).message }, 500);
  }
}
