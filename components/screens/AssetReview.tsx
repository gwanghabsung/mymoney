"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { makeAssetReview, useAssetReview } from "@/lib/data";
import { won } from "@/lib/format";
import { Icon, IconTile } from "../Icon";
import { Skeleton, useToast } from "../ui";
import { BackBar } from "./Settings";

const dateText = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일`;
};

/** [봐 주기] 를 누르면 AI 에게 맡긴다. 끝나면 goTo 로 보낸다 */
function useAsk(goTo?: string) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  // 서버가 알려 주는 이유(키가 없어요, 자산을 먼저 적어 주세요)를 그대로 보여 준다
  const ask = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await makeAssetReview();
      toast("자산 분배를 봤어요");
      if (goTo) router.push(goTo);
    } catch (e) {
      console.error(e);
      toast((e as Error).message || "봐 드리지 못했어요. 잠시 뒤에 다시 해 주세요.");
    } finally {
      setBusy(false);
    }
  };
  return { ask, busy };
}

/**
 * 자산 탭에 놓는 한 줄. 아직 안 봤으면 권하고, 봤으면 진단 화면으로 보낸다.
 * 숫자는 코드가 세어 보내고 AI 는 말만 쓴다. 종목 추천이나 수익률 예측은 하지 않는다.
 */
export function AssetReviewBanner() {
  const { data: review } = useAssetReview();
  const { ask, busy } = useAsk("/assets/review");

  if (!review) {
    return (
      <section className="card ar-empty">
        <IconTile name="sparkles" color="#5f6e84" small />
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: "block", fontSize: 15, fontWeight: 600 }}>자산 분배를 봐 드릴까요?</span>
          <span style={{ display: "block", fontSize: 13, color: "var(--ink2)", marginTop: 2, lineHeight: 1.55 }}>
            비상금이 몇 달치인지, 한쪽에 쏠리지 않았는지 짚어 드려요.
          </span>
        </span>
        <button type="button" className="btn m primary" onClick={ask} disabled={busy}>
          {busy ? "보는 중" : "봐 주기"}
        </button>
      </section>
    );
  }

  return (
    <Link href="/assets/review" className="notice">
      <IconTile name="sparkles" color="#5f6e84" small />
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: "block", fontSize: 15, fontWeight: 600 }}>{review.output.headline}</span>
        <span style={{ display: "block", fontSize: 13, color: "var(--ink2)", marginTop: 2 }}>
          AI가 본 자산 짜임새 · {dateText(review.created_at)}
        </span>
      </span>
      <Icon name="chevron-right" className="chev" />
    </Link>
  );
}

/** 진단 전체 화면 */
export function AssetReviewScreen() {
  const { data: review } = useAssetReview();
  const { ask, busy } = useAsk();

  if (review === undefined) {
    return <main className="page"><BackBar title="자산 분배" href="/assets" /><Skeleton h={200} /><Skeleton h={160} /></main>;
  }

  if (!review) {
    return (
      <main className="page">
        <BackBar title="자산 분배" href="/assets" />
        <section className="card">
          <p className="empty" style={{ padding: "32px 8px", lineHeight: 1.7 }}>
            아직 본 적이 없어요.<br />지금 적어 둔 자산으로 짜임새를 봐 드릴게요.
          </p>
        </section>
        <button type="button" className="btn primary" onClick={ask} disabled={busy}>
          <Icon name="sparkles" />{busy ? "보는 중" : "자산 분배 봐 주기"}
        </button>
      </main>
    );
  }

  const { input, output } = review;

  return (
    <main className="page wide">
      <BackBar title="자산 분배" href="/assets" />

      <div className="cols lean">
        <div className="col">
          <section className="card grade-card">
            <p className="cap">AI가 본 자산 짜임새</p>
            <p className="mid" style={{ fontSize: 21, marginTop: 6, lineHeight: 1.4 }}>{output.headline}</p>
            <p className="rep-body">{output.summary}</p>
            <div className="hr" style={{ margin: "16px 0 6px" }} />
            <div className="plan-row num"><span className="k">바로 쓸 수 있는 돈</span>
              <span className="v">{won(input.cash)}원{input.cash_months != null && ` · ${input.cash_months}달치`}</span>
            </div>
            {input.groups.filter((g) => g.role !== "빚").map((g) => (
              <div key={g.name} className="plan-row num"><span className="k">{g.name}</span>
                <span className="v">{won(g.amount)}원 <span className="faint">{g.pct}%</span></span>
              </div>
            ))}
            {input.debt_total > 0 && (
              <div className="plan-row num"><span className="k">빚</span><span className="v danger">{won(input.debt_total)}원</span></div>
            )}
          </section>

          <section className="card" style={{ background: "var(--brand-soft)", boxShadow: "none" }}>
            <p style={{ fontSize: 15, lineHeight: 1.65 }}>{output.closing}</p>
          </section>

          <p className="cap-s center" style={{ margin: "0 4px 10px", lineHeight: 1.6 }}>
            {dateText(review.created_at)}에 적어 둔 숫자로 봤어요.<br />
            투자 권유가 아니에요. 어디에 얼마가 나뉘어 있는지 짜임새만 봐 드려요.
          </p>
          <button type="button" className="btn l soft" onClick={ask} disabled={busy}>
            <Icon name="sparkles" />{busy ? "다시 보는 중" : "다시 봐 주기"}
          </button>
        </div>

        <div className="col">
          {output.risks.length > 0 && (
            <>
              <div className="sec-head"><h2>눈여겨볼 것</h2></div>
              {output.risks.map((r) => (
                <section key={r.title} className="card rep-card scold">
                  <div className="rep-head">
                    <IconTile name="zap" color="#c8323a" small />
                    <span className="t">{r.title}</span>
                  </div>
                  <p className="fact">{r.fact}</p>
                  <p className="rep-body">{r.why}</p>
                  <p className="rule"><Icon name="chevron-right" />{r.fix}</p>
                </section>
              ))}
            </>
          )}

          {output.good.length > 0 && (
            <>
              <div className="sec-head"><h2>잘 짜인 것</h2></div>
              {output.good.map((g) => (
                <section key={g.title} className="card rep-card">
                  <div className="rep-head">
                    <IconTile name="circle-check" color="#2f7a5a" small />
                    <span className="t">{g.title}</span>
                  </div>
                  <p className="rep-body">{g.detail}</p>
                </section>
              ))}
            </>
          )}

          {output.moves.length > 0 && (
            <>
              <div className="sec-head"><h2>지금 할 일</h2></div>
              <section className="card tight">
                {output.moves.map((m, i) => (
                  <div key={m.text} className="row">
                    <span className="pill brand num">{i + 1}</span>
                    <span className="main">
                      <span className="t" style={{ whiteSpace: "normal" }}>{m.text}</span>
                      <span className="s" style={{ whiteSpace: "normal" }}>{m.why}</span>
                    </span>
                  </div>
                ))}
              </section>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
