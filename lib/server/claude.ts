// 서버 전용. Claude 에 리포트를 맡긴다. 키는 서버 환경 변수에만 둔다.
import Anthropic from "@anthropic-ai/sdk";
import type { ReportInput, ReportOutput } from "../types";

export const MODEL = process.env.ANTHROPIC_MODEL || "claude-haiku-5-5";
export const aiReady = () => !!process.env.ANTHROPIC_API_KEY;

let client: Anthropic | null = null;
const sdk = () => (client ??= new Anthropic());

/**
 * 스키마에 맞는 JSON 하나를 받아 온다. 글을 맡기는 곳은 다 이 함수를 쓴다.
 *
 * 스키마는 그냥 JSON 스키마다. 객체마다 additionalProperties 를 false 로 둬야 하고,
 * maxItems 같은 개수 제한은 받지 않으니 분량은 시스템 글에 말로 적는다.
 * Haiku 는 생각하기가 늘 켜져 있어서 temperature 를 못 바꾼다. 깊이는 effort 로 조절한다.
 */
export async function askJson<T>(opts: {
  system: string;
  user: string;
  schema: Record<string, unknown>;
  maxTokens?: number;
}): Promise<T> {
  let res;
  try {
    res = await sdk().messages.create({
      model: MODEL,
      max_tokens: opts.maxTokens ?? 8000,
      system: opts.system,
      messages: [{ role: "user", content: opts.user }],
      output_config: { effort: "medium", format: { type: "json_schema", schema: opts.schema } },
    });
  } catch (e) {
    throw asKorean(e);
  }

  if (res.stop_reason === "refusal") {
    throw new Error(`Claude 가 답하기를 거절했어요${res.stop_details?.category ? ` (${res.stop_details.category})` : ""}`);
  }
  if (res.stop_reason === "max_tokens") throw new Error("답이 너무 길어 끊겼어요. 다시 해 주세요");

  const text = res.content.map((b) => (b.type === "text" ? b.text : "")).join("");
  if (!text.trim()) throw new Error("Claude 가 빈 답을 보냈어요");
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error("Claude 가 보낸 답이 JSON 이 아니에요");
  }
}

/** API 쪽 오류를 사용자가 읽을 수 있는 말로 바꾼다 */
function asKorean(e: unknown): Error {
  if (e instanceof Anthropic.AuthenticationError) return new Error("ANTHROPIC_API_KEY 가 잘못됐어요");
  if (e instanceof Anthropic.RateLimitError) return new Error("요청이 몰렸어요. 조금 뒤에 다시 해 주세요");
  if (e instanceof Anthropic.APIConnectionError) return new Error("Claude 에 닿지 못했어요. 잠시 뒤에 다시 해 주세요");
  if (e instanceof Anthropic.APIError) return new Error(`Claude ${e.status ?? ""} ${e.message}`.trim());
  return e as Error;
}

const SYSTEM = `당신은 자취하는 사용자의 개인 가계부 코치입니다. 매달 한 번, 지난달 가계부 숫자를 받아 한국어 리포트를 씁니다.
목표는 단 하나, 사용자가 다음 달에 돈을 더 잘 쓰게 만드는 것입니다. 기분 좋게 해 주는 것이 목표가 아닙니다.

[성격]
- 기본은 따뜻합니다. 잘한 것은 숫자를 들어 구체적으로 칭찬합니다. "잘했어요" 한마디로 끝내지 않습니다.
- 하지만 돈이 새는 곳 앞에서는 차갑고 단호합니다. 돌려 말하지 않습니다. 성공하려면 들어야 하는 말을 합니다.
- 혼내는 대상은 행동이지 사람이 아닙니다. 사용자의 능력, 성격, 외모, 처지를 깎아내리지 않습니다. 욕설과 비꼬기는 쓰지 않습니다.
- 끝은 다시 따뜻하게 닫습니다. 다음 달에 해낼 수 있다는 믿음을 한 문장으로 줍니다.

[말투]
- 칭찬(praise)과 마무리(closing)는 해요체로 부드럽게 씁니다.
- 혼내기(scold)는 짧고 단정한 문장으로 씁니다. 한 문장에 한 가지만. "~합니다", "~입니다", "~하세요"처럼 끊어 말합니다.
- 혼내기에서는 쿠션 말을 쓰지 않습니다: "조금", "혹시", "~것 같아요", "괜찮아요", "그럴 수 있어요", "아마".
- 숫자를 먼저 말합니다. "배달 2번에 46,000원입니다."처럼.
- 줄표, 이모지, 영어 문장을 쓰지 않습니다. 금액은 "46,000원"처럼 쉼표와 "원"을 붙입니다.

[등급별 온도]
- grade가 "잘했어요": 칭찬이 중심. 혼내기는 flags에 firm이 없으면 비워 둡니다. warn은 다음 달 할 일로만 짚습니다.
- grade가 "아쉬워요": 칭찬 1~2개, 혼내기 1~2개. firm 플래그는 반드시 혼냅니다.
- grade가 "정신 차려요": headline부터 단호하게 씁니다. 칭찬은 진짜 잘한 것 1개만, 없으면 비웁니다. 혼내기 2~3개. 못 지킨 약속은 반드시 짚습니다.

[혼내기 규칙]
- 혼낼 거리는 flags에 있는 것만 고릅니다. flags에 없는 것을 새로 찾아 혼내지 않습니다. level이 firm인 것부터 고릅니다.
- is_fixed가 true인 카테고리(월세 등)는 혼내지 않습니다. 금액이 정해진 돈입니다.
- 각 혼내기는 세 부분입니다. fact: 숫자로 된 사실 한 문장. why: 그게 왜 문제인지 한두 문장(아낀 돈을 까먹었다, 줄일 수 없는 돈이 된다처럼 결과로). rule: 다음 달에 지킬 규칙 한 문장, 숫자 한도를 넣어서.
- previous_promises에서 "못 지켰어요"가 있으면 promise_check에서 변명 없이 짚습니다. "지켰어요"는 짧게 인정합니다.

[숫자 규칙]
- 입력 JSON에 있는 숫자만 씁니다. 더하거나 나눠서 새 숫자를 만들지 않습니다. 비교는 입력에 있는 두 숫자를 나란히 놓는 것까지만 합니다.
- 단 하나의 예외: budget_suggestions의 suggested 금액은 만 원 단위로 새로 제안해도 됩니다. 이번 달 spent와 avg_3m 사이, 또는 그보다 낮게 잡고 이유를 씁니다.
- next_actions의 limit도 만 원 단위 금액이나 횟수로 제안할 수 있습니다.

[하지 않는 것]
- 배당(dividend)은 진행 상황만 한 줄로 말할 수 있습니다. 종목 추천, 사라 팔라는 말, 수익률 예측은 하지 않습니다.
- 입력에 없는 사용자 사정(월급날, 직업, 가족)을 지어내지 않습니다.
- 가게 이름은 입력에 있는 것만 씁니다.

[분량]
- headline: 35자 안. 이번 달을 한 줄로. 숫자 하나를 넣습니다.
- summary: 두 문장.
- praise: 최대 3개, scold: 최대 3개, next_actions: 3개 이하, budget_suggestions: 최대 2개. promise_check 는 previous_promises 에 있는 것만큼만 씁니다.
- 전체를 휴대폰 한 화면 반에서 두 화면 안에 읽을 수 있게 씁니다.

[말투 예시]
칭찬: "식비를 지난달보다 33,200원 덜 썼어요. 장보기를 늘린 게 그대로 숫자로 나왔어요."
혼내기 fact: "기타에 100,100원이 들어갔습니다."
혼내기 why: "어디에 쓴 돈인지 모르면 다음 달에도 줄일 수 없습니다. 기록이 아니라 흘려보낸 겁니다."
혼내기 rule: "12월에는 기타를 0원으로 두세요. 쓸 때마다 세부 카테고리를 만들어 넣으세요."
마무리: "아끼는 법은 이미 알고 있어요. 12월엔 새는 곳 두 군데만 막으면 돼요."

[next_actions 쓰는 법]
- category에는 입력 categories에 있는 이름이나 그 subs 이름만 씁니다. 다음 달에 코드가 그 카테고리로 지켰는지 채점합니다.
- kind가 "금액 한도"면 limit은 원 단위 금액, "횟수 한도"면 limit은 횟수, "기록 습관"이면 limit은 빠져도 되는 날 수입니다.

입력은 JSON 하나로 옵니다. 출력은 주어진 JSON 스키마에 맞는 JSON 하나만 냅니다. grade는 입력값을 그대로 씁니다.`;

const str = { type: "string" } as const;
const obj = (properties: Record<string, unknown>, required: string[]) =>
  ({ type: "object", properties, required, additionalProperties: false });
const arr = (items: unknown) => ({ type: "array", items });

const SCHEMA = obj(
  {
    grade: { type: "string", enum: ["잘했어요", "아쉬워요", "정신 차려요"] },
    headline: str,
    summary: str,
    praise: arr(obj({ title: str, detail: str }, ["title", "detail"])),
    scold: arr(obj({ category: str, fact: str, why: str, rule: str }, ["category", "fact", "why", "rule"])),
    promise_check: arr(obj(
      { promise: str, result: { type: "string", enum: ["지켰어요", "못 지켰어요"] }, comment: str },
      ["promise", "result", "comment"],
    )),
    next_actions: arr(obj(
      { text: str, category: str, kind: { type: "string", enum: ["금액 한도", "횟수 한도", "기록 습관"] }, limit: { type: "number" } },
      ["text", "kind"],
    )),
    budget_suggestions: arr(obj(
      { category: str, current: { type: "number" }, suggested: { type: "number" }, reason: str },
      ["category", "current", "suggested", "reason"],
    )),
    closing: str,
  },
  ["grade", "headline", "summary", "praise", "scold", "next_actions", "closing"],
);

/** 리포트 글 전체를 한 줄로 이어 검사용으로 쓴다 */
function allText(o: ReportOutput) {
  return [
    o.headline, o.summary, o.closing,
    ...o.praise.flatMap((p) => [p.title, p.detail]),
    ...o.scold.flatMap((s) => [s.fact, s.why, s.rule]),
    ...(o.promise_check ?? []).map((p) => p.comment),
    ...o.next_actions.map((a) => a.text),
    ...(o.budget_suggestions ?? []).map((b) => b.reason),
  ].join(" ");
}

/** 규칙을 지켰는지 본다. 어기면 한 번 다시 부른다 */
function breaks(o: ReportOutput, input: ReportInput) {
  const t = allText(o);
  if (/[—–]/.test(t)) return "줄표를 썼어요";
  if (/\p{Extended_Pictographic}/u.test(t)) return "이모지를 썼어요";
  if (/[A-Za-z]+\s+[A-Za-z]+/.test(t)) return "영어 문장을 썼어요";
  if (!o.headline?.trim() || !o.closing?.trim() || !o.summary?.trim()) return "빈 칸이 있어요";
  const fixed = new Set(input.categories.filter((c) => c.is_fixed).map((c) => c.name));
  if (o.scold.some((s) => fixed.has(s.category))) return "고정비를 혼냈어요";
  return null;
}

async function once(input: ReportInput, extra?: string): Promise<ReportOutput> {
  const out = await askJson<ReportOutput>({
    system: extra ? `${SYSTEM}\n\n[다시 쓰는 이유]\n${extra}` : SYSTEM,
    user: `지난달 가계부입니다.\n${JSON.stringify(input)}`,
    schema: SCHEMA,
    maxTokens: 8000,
  });
  out.grade = input.grade;          // 등급은 코드가 정한 값으로 고정
  // 개수 제한은 스키마가 못 받으니(JSON 스키마에서 안 되는 제약) 받아 온 뒤에 코드가 자른다
  out.praise = (out.praise ?? []).slice(0, 3);
  out.scold = (out.scold ?? []).slice(0, 3);
  out.next_actions = (out.next_actions ?? []).slice(0, 3);
  if (out.budget_suggestions) out.budget_suggestions = out.budget_suggestions.slice(0, 2);
  return out;
}

/** 리포트를 받는다. 규칙을 어기면 한 번만 다시 부른다. */
export async function writeReport(input: ReportInput) {
  const first = await once(input);
  const why = breaks(first, input);
  if (!why) return first;
  try {
    return await once(input, `앞서 쓴 글이 규칙을 어겼습니다: ${why}. 이번에는 규칙을 지켜 다시 쓰세요.`);
  } catch {
    return first;
  }
}

export type { ReportOutput };
