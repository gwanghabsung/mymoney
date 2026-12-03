import { buildAssetInput } from "@/lib/server/asset-review";
import { MODEL, geminiReady } from "@/lib/server/gemini";
import { reviewAssets } from "@/lib/server/gemini-assets";
import { authed, json } from "@/lib/server/push";

/** 앱에서 [자산 분배 봐 주기] 를 누르면 부른다. 하루에 몇 번이고 다시 받을 수 있다. */
export async function POST(req: Request) {
  const me = await authed(req);
  if (!me) return json({ error: "로그인이 필요해요" }, 401);
  if (!geminiReady()) return json({ error: "GEMINI_API_KEY 가 없어요" }, 503);

  try {
    const input = await buildAssetInput(me.db, me.userId);
    if (input.asset_total === 0 && input.debt_total === 0) {
      return json({ error: "자산을 먼저 적어 주세요" }, 400);
    }
    const output = await reviewAssets(input);
    const { data, error } = await me.db.from("asset_reviews")
      .insert({ user_id: me.userId, input, output, model: MODEL })
      .select("id, created_at").single();
    if (error) throw new Error(error.message);
    return json({ id: data.id, created_at: data.created_at, input, output, model: MODEL });
  } catch (e) {
    return json({ error: (e as Error).message }, 400);
  }
}
