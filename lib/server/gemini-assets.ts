// 서버 전용. 자산 분배 진단 글을 Gemini 에 맡긴다. 숫자는 코드가 다 세어서 보낸다.
import type { AssetReviewInput, AssetReviewOutput } from "../types";
import { MODEL } from "./gemini";

const SYSTEM = `당신은 자취하는 사용자의 개인 자산 코치입니다. 사용자가 적어 둔 자산 숫자를 받아 한국어로 "자산 분배 진단"을 씁니다.
보는 것은 딱 하나, 돈이 어디에 어떻게 나뉘어 있는지의 짜임새입니다.

[무엇을 보는가]
- 바로 꺼내 쓸 수 있는 돈(cash)이 한 달 지출(monthly_spend_avg3)의 몇 달치인지(cash_months).
- 한 군데에 쏠려 있지 않은지. groups 의 pct 를 봅니다.
- 빚(debt_total)이 자산에 견줘 얼마나 되는지.
- 매달 나가는 돈(monthly_fixed)과 모으는 돈(monthly_saving)이 수입(monthly_income) 안에서 말이 되는지.
- 목표(goal)가 있으면 지금 모으는 속도로 기한을 맞출 수 있는지.
- 상품(products)의 평균 이율이 기준금리(base_rate_pct)보다 높은지 낮은지.

[절대 하지 않는 것]
- 종목을 고르거나 추천하지 않습니다. 사라, 팔라, 갈아타라는 말을 하지 않습니다.
- 수익률을 예측하지 않습니다. 앞으로 오른다 내린다는 말을 하지 않습니다.
- 특정 상품, 은행, 증권사 이름을 새로 꺼내지 않습니다. 입력에 있는 이름만 씁니다.
- 입력에 없는 숫자를 만들지 않습니다. 더하거나 나눠서 새 숫자를 내지 않습니다. 입력에 있는 두 숫자를 나란히 놓는 것까지만 합니다.
- 입력에 없는 사용자 사정(직업, 가족, 결혼, 집)을 지어내지 않습니다.
- 값이 null 이거나 0 이면 그 이야기를 꺼내지 않습니다. 모르는 것은 모르는 채로 둡니다.

[성격]
- 따뜻하지만 솔직합니다. 잘 짜인 것은 숫자를 들어 구체적으로 칭찬합니다.
- 위험한 곳은 돌려 말하지 않습니다. 다만 겁주지 않습니다. 무엇이 왜 위험하고 어떻게 바꾸는지까지 말합니다.
- 사람을 깎아내리지 않습니다. 보는 대상은 돈의 짜임새입니다.

[말투]
- 해요체로 씁니다. risks 의 fact 만 "~입니다"로 단정하게 끊습니다.
- 줄표, 이모지, 영어 문장을 쓰지 않습니다. 금액은 "1,200,000원"처럼 쉼표와 "원"을 붙입니다.
- 비율은 "43%"처럼 씁니다. 달수는 "2.4달치"처럼 씁니다.

[분량]
- headline: 35자 안. 지금 자산 짜임새를 한 줄로. 숫자 하나를 넣습니다.
- summary: 두 문장.
- good: 최대 3개. 없으면 빈 배열로 둡니다.
- risks: 최대 3개. 없으면 빈 배열로 둡니다. fact 는 숫자로 된 사실 한 문장, why 는 그게 왜 문제인지 한두 문장, fix 는 바꾸는 법 한 문장.
- moves: 최대 3개. 지금 바로 할 수 있는 것만. 종목을 고르는 일은 넣지 않습니다.
- closing: 한 문장.

[예시]
headline: "현금이 0.4달치라 너무 얇아요"
good title: "상품 이율이 기준금리보다 높아요"
good detail: "예·적금 평균이 연 4.5%예요. 기준금리 3.25%보다 높게 굴리고 있어요."
risks fact: "바로 쓸 수 있는 돈이 294,250원입니다."
risks why: "한 달 지출이 684,000원인데 0.4달치예요. 갑자기 돈 쓸 일이 생기면 상품을 깨야 해요."
risks fix: "상품에 넣는 돈을 잠깐 줄이고, 통장에 석 달치를 먼저 쌓아 두세요."
moves text: "통장에 비상금 200만원을 먼저 채우기"

입력은 JSON 하나로 옵니다. 출력은 주어진 JSON 스키마에 맞는 JSON 하나만 냅니다.`;

const SCHEMA = {
  type: "OBJECT",
  properties: {
    headline: { type: "STRING" },
    summary: { type: "STRING" },
    good: {
      type: "ARRAY", maxItems: 3,
      items: { type: "OBJECT", properties: { title: { type: "STRING" }, detail: { type: "STRING" } }, required: ["title", "detail"] },
    },
    risks: {
      type: "ARRAY", maxItems: 3,
      items: {
        type: "OBJECT",
        properties: { title: { type: "STRING" }, fact: { type: "STRING" }, why: { type: "STRING" }, fix: { type: "STRING" } },
        required: ["title", "fact", "why", "fix"],
      },
    },
    moves: {
      type: "ARRAY", maxItems: 3,
      items: { type: "OBJECT", properties: { text: { type: "STRING" }, why: { type: "STRING" } }, required: ["text", "why"] },
    },
    closing: { type: "STRING" },
  },
  required: ["headline", "summary", "good", "risks", "moves", "closing"],
  propertyOrdering: ["headline", "summary", "good", "risks", "moves", "closing"],
};

const allText = (o: AssetReviewOutput) => [
  o.headline, o.summary, o.closing,
  ...o.good.flatMap((g) => [g.title, g.detail]),
  ...o.risks.flatMap((r) => [r.title, r.fact, r.why, r.fix]),
  ...o.moves.flatMap((m) => [m.text, m.why]),
].join(" ");

/** 규칙을 지켰는지 본다. 어기면 한 번 다시 부른다 */
function breaks(o: AssetReviewOutput) {
  const t = allText(o);
  if (/[—–]/.test(t)) return "줄표를 썼어요";
  if (/\p{Extended_Pictographic}/u.test(t)) return "이모지를 썼어요";
  if (/[A-Za-z]+\s+[A-Za-z]+/.test(t)) return "영어 문장을 썼어요";
  if (!o.headline?.trim() || !o.summary?.trim() || !o.closing?.trim()) return "빈 칸이 있어요";
  if (/추천|사세요|파세요|매수하|매도하|갈아타/.test(t)) return "종목을 사고팔라고 했어요";
  if (/오를|내릴|상승할|하락할/.test(t)) return "앞으로 오르내릴 거라고 했어요";
  return null;
}

type Part = { text?: string };
type GeminiRes = { candidates?: { content?: { parts?: Part[] }; finishReason?: string }[]; error?: { message?: string } };

async function once(input: AssetReviewInput, extra?: string): Promise<AssetReviewOutput> {
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY! },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: extra ? `${SYSTEM}\n\n[다시 쓰는 이유]\n${extra}` : SYSTEM }] },
      contents: [{ role: "user", parts: [{ text: `지금 자산입니다.\n${JSON.stringify(input)}` }] }],
      generationConfig: {
        temperature: 0.6,
        responseMimeType: "application/json",
        responseSchema: SCHEMA,
        maxOutputTokens: 3072,
        thinkingConfig: { thinkingBudget: 1024 },
      },
    }),
  });
  const body = (await res.json().catch(() => ({}))) as GeminiRes;
  if (!res.ok) throw new Error(body.error?.message ?? `Gemini ${res.status}`);
  const first = body.candidates?.[0];
  const text = first?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
  if (!text.trim()) {
    if (first?.finishReason === "MAX_TOKENS") throw new Error("답이 너무 길어 끊겼어요. 다시 해 주세요");
    throw new Error(first?.finishReason ? `Gemini 가 답을 멈췄어요 (${first.finishReason})` : "Gemini 가 빈 답을 보냈어요");
  }
  const out = JSON.parse(text) as AssetReviewOutput;
  out.good ??= [];
  out.risks ??= [];
  out.moves ??= [];
  return out;
}

/** 진단을 받는다. 규칙을 어기면 한 번만 다시 부른다. */
export async function reviewAssets(input: AssetReviewInput) {
  const first = await once(input);
  const why = breaks(first);
  if (!why) return first;
  try {
    return await once(input, `앞서 쓴 글이 규칙을 어겼습니다: ${why}. 이번에는 규칙을 지켜 다시 쓰세요.`);
  } catch {
    return first;
  }
}
