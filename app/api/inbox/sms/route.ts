import { parseSms } from "@/lib/parse-sms";
import { adminDb, json, pushReady, sendToSubs } from "@/lib/server/push";

/**
 * 아이폰 단축어가 문자를 보내 주는 곳.
 * POST /api/inbox/sms?token=...   본문: { text: "문자 내용" }  (text=... 로 보내도 받는다)
 * 토큰은 settings.webhook_token. 로그인 없이 쓰므로 이 토큰이 열쇠다.
 */
export async function POST(req: Request) {
  const url = new URL(req.url);
  const token = url.searchParams.get("token") ?? req.headers.get("x-token") ?? "";
  if (!token || token.length < 16) return json({ error: "토큰이 없어요" }, 401);

  const db = adminDb();
  if (!db) return json({ error: "SUPABASE_SECRET_KEY 가 없어요" }, 503);

  const { data: owner, error: ownerErr } = await db.from("settings").select("user_id, inbox_alert").eq("webhook_token", token).maybeSingle();
  if (ownerErr) return json({ error: ownerErr.message }, 500);
  if (!owner) return json({ error: "토큰이 맞지 않아요" }, 401);

  let text = "";
  const type = req.headers.get("content-type") ?? "";
  if (type.includes("application/json")) {
    const body = await req.json().catch(() => ({}));
    text = String((body as { text?: string }).text ?? "");
  } else {
    const body = await req.text();
    text = body.startsWith("text=") ? decodeURIComponent(body.slice(5).replace(/\+/g, " ")) : body;
  }
  text = text.trim().slice(0, 2000);
  if (!text) return json({ error: "내용이 비어 있어요" }, 400);

  const parsed = parseSms(text);
  if (!parsed) return json({ skipped: "금액을 못 찾았어요" });

  const { error } = await db.from("inbox_items").insert({
    user_id: owner.user_id,
    source: "sms",
    raw_text: text,
    status: "pending",
    parsed: {
      kind: parsed.kind,
      amount: parsed.amount,
      memo: parsed.merchant,
      occurred_at: parsed.occurredAt ?? new Date().toISOString(),
      card_hint: parsed.cardHint,
      ticker: parsed.ticker,
    },
  });
  if (error) return json({ error: error.message }, 500);

  if (owner.inbox_alert && pushReady()) {
    const { data: subs } = await db.from("push_subs").select("id, endpoint, p256dh, auth").eq("user_id", owner.user_id);
    await sendToSubs(db, subs ?? [], {
      title: `${parsed.amount.toLocaleString("ko-KR")}원 ${parsed.kind === "income" ? "들어왔어요" : "썼어요"}`,
      body: `${parsed.merchant ?? "어디"} · 눌러서 맞는지 확인해 주세요`,
      tag: "inbox",
      url: "/inbox",
    });
  }
  return json({ ok: true, amount: parsed.amount, merchant: parsed.merchant });
}
