// 서버 전용. 숫자를 모아(report.ts) 글을 받고(gemini.ts) 저장한다.
import type { SupabaseClient } from "@supabase/supabase-js";
import { MODEL, geminiReady, writeReport } from "./gemini";
import { buildInput, savePromises } from "./report";

/** 리포트 하나는 3번까지만 다시 쓸 수 있다 */
export const REWRITE_MAX = 3;

export type MadeReport = { month: string; grade: string; rewrite_count: number };

export async function makeReport(
  db: SupabaseClient, userId: string, month: string, opts: { rewrite?: boolean } = {},
): Promise<MadeReport> {
  if (!geminiReady()) throw new Error("GEMINI_API_KEY 가 없어요");

  const { data: old } = await db.from("reports").select("rewrite_count").eq("user_id", userId).eq("month", month).maybeSingle();
  if (old && !opts.rewrite) throw new Error("그 달 리포트는 이미 있어요");
  const count = old ? Number(old.rewrite_count) + 1 : 0;
  if (count > REWRITE_MAX) throw new Error(`다시 쓰기는 ${REWRITE_MAX}번까지예요`);

  const input = await buildInput(db, userId, month);
  if (input.expense_total === 0 && input.income_total === 0) throw new Error("그 달에는 기록이 없어요");

  const output = await writeReport(input);
  await savePromises(db, userId, month, output.next_actions);

  const { error } = await db.from("reports").upsert(
    { user_id: userId, month, grade: input.grade, input, output, model: MODEL, rewrite_count: count },
    { onConflict: "user_id,month" },
  );
  if (error) throw new Error(error.message);
  return { month, grade: input.grade, rewrite_count: count };
}
