import { buildAssetInput } from "@/lib/server/asset-review";
import { MODEL, aiReady } from "@/lib/server/claude";
import { reviewAssets } from "@/lib/server/claude-assets";
import { authed, json } from "@/lib/server/push";

/** AI 가 글을 쓰는 데 20초 넘게 걸린다. 기본 제한(10초)으로는 중간에 끊긴다 */
export const maxDuration = 60;

/** 앱에서 [자산 분배 봐 주기] 를 누르면 부른다. 하루에 몇 번이고 다시 받을 수 있다. */
export async function POST(req: Request) {
  const me = await authed(req);
  if (!me) return json({ error: "로그인이 필요해요" }, 401);
  if (!aiReady()) return json({ error: "ANTHROPIC_API_KEY 가 없어요" }, 503);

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
