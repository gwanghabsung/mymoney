import { authed, json, pushReady, sendToSubs } from "@/lib/server/push";

/** 설정 화면의 [시험 알림 보내기] */
export async function POST(req: Request) {
  const me = await authed(req);
  if (!me) return json({ error: "로그인이 필요해요" }, 401);
  if (!pushReady()) return json({ error: "서버에 알림 키(VAPID)가 없어요" }, 503);
  const { data: subs, error } = await me.db.from("push_subs").select("id, endpoint, p256dh, auth");
  if (error) return json({ error: error.message }, 500);
  const sent = await sendToSubs(me.db, subs ?? [], {
    title: "알림이 잘 와요",
    body: "예산 알림과 밤 기록 알림이 이렇게 와요.",
    tag: "test",
    url: "/settings",
  });
  return json({ sent, devices: subs?.length ?? 0 });
}
