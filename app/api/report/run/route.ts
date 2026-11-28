import { makeReport } from "@/lib/server/make-report";
import { addMonths } from "@/lib/server/report";
import { authed, json, kstNow } from "@/lib/server/push";

/** 앱에서 [리포트 만들기] 나 [다시 쓰기] 를 누르면 부른다. */
export async function POST(req: Request) {
  const me = await authed(req);
  if (!me) return json({ error: "로그인이 필요해요" }, 401);

  const body = (await req.json().catch(() => ({}))) as { month?: string; rewrite?: boolean };
  const month = /^\d{4}-\d{2}$/.test(body.month ?? "") ? body.month! : addMonths(kstNow().month, -1);

  try {
    return json(await makeReport(me.db, me.userId, month, { rewrite: !!body.rewrite }));
  } catch (e) {
    return json({ error: (e as Error).message }, 400);
  }
}
