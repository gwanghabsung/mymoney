import { josa, won } from "@/lib/format";
import { authed, json, kstNow, pushReady, sendToSubs } from "@/lib/server/push";

type Cat = { id: string; parent_id: string | null; name: string; is_fixed: boolean };

/**
 * 지출을 저장한 뒤 앱이 부른다. 이번 달 예산을 50·75·90% 넘긴 곳이 새로 생기면 알림을 보낸다.
 * 같은 단계는 한 달에 한 번만 (alert_log). 고정비 카테고리는 경고하지 않는다.
 */
export async function POST(req: Request) {
  const me = await authed(req);
  if (!me) return json({ error: "로그인이 필요해요" }, 401);
  const { db } = me;

  const { data: settings } = await db.from("settings").select("budget_alerts, thresholds").maybeSingle();
  if (!settings?.budget_alerts) return json({ skipped: "꺼져 있음" });
  const thresholds = ((settings.thresholds as number[]) ?? [50, 75, 90]).filter((t) => [50, 75, 90].includes(t)).sort((a, b) => a - b);
  if (!thresholds.length) return json({ skipped: "단계 없음" });

  const now = kstNow();
  const txs: { amount: number; category_id: string | null }[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from("transactions").select("amount, category_id").eq("kind", "expense")
      .gte("occurred_at", now.monthStart).lt("occurred_at", now.monthEnd).range(from, from + 999);
    if (error) return json({ error: error.message }, 500);
    txs.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  const [{ data: budgets }, { data: cats }, { data: logs }, { data: subs }] = await Promise.all([
    db.from("budgets").select("category_id, amount").eq("month", now.month),
    db.from("categories").select("id, parent_id, name, is_fixed"),
    db.from("alert_log").select("category_id, threshold").eq("month", now.month),
    db.from("push_subs").select("id, endpoint, p256dh, auth"),
  ]);

  const byId = new Map((cats as Cat[] | null ?? []).map((c) => [c.id, c]));
  const topOf = (id: string | null) => { const c = id ? byId.get(id) : undefined; return c ? (c.parent_id ?? c.id) : null; };
  const spentByTop = new Map<string, number>();
  let total = 0;
  for (const t of txs) {
    const amt = Number(t.amount);
    total += amt;
    const top = topOf(t.category_id);
    if (top) spentByTop.set(top, (spentByTop.get(top) ?? 0) + amt);
  }

  const catBudgets = (budgets ?? []).filter((b) => b.category_id);
  const totalBudget = Number((budgets ?? []).find((b) => !b.category_id)?.amount ?? catBudgets.reduce((a, b) => a + Number(b.amount), 0));
  const targets: { key: string | null; name: string; budget: number; spent: number }[] = [];
  if (totalBudget > 0) targets.push({ key: null, name: "이번 달", budget: totalBudget, spent: total });
  for (const b of catBudgets) {
    const c = byId.get(b.category_id!);
    if (!c || c.is_fixed || Number(b.amount) <= 0) continue;
    targets.push({ key: c.id, name: c.name, budget: Number(b.amount), spent: spentByTop.get(c.id) ?? 0 });
  }

  const done = new Set((logs ?? []).map((l) => `${l.category_id ?? "total"}:${l.threshold}`));
  const newLogs: { month: string; category_id: string | null; threshold: number }[] = [];
  const alerts: { key: string | null; name: string; t: number; left: number }[] = [];
  for (const g of targets) {
    const pct = (g.spent / g.budget) * 100;
    const fresh = thresholds.filter((t) => pct >= t && !done.has(`${g.key ?? "total"}:${t}`));
    if (!fresh.length) continue;
    fresh.forEach((t) => newLogs.push({ month: now.month, category_id: g.key, threshold: t }));
    alerts.push({ key: g.key, name: g.name, t: Math.max(...fresh), left: g.budget - g.spent });
  }
  if (!newLogs.length) return json({ sent: 0, alerts: 0 });

  const { error: logErr } = await db.from("alert_log").upsert(newLogs, { onConflict: "user_id,month,category_id,threshold", ignoreDuplicates: true });
  if (logErr) return json({ error: logErr.message }, 500);
  if (!pushReady()) return json({ skipped: "알림 키 없음", alerts: alerts.length });

  let sent = 0;
  for (const a of alerts) {
    const isTotal = a.key === null;
    const title = isTotal ? `이번 달 예산 ${a.t}%를 썼어요` : `${a.name} 예산 ${a.t}%를 썼어요`;
    const leftText = a.left >= 0 ? `${won(a.left)}원이에요` : `${won(-a.left)}원 넘었어요`;
    const body = `남은 ${isTotal ? "예산은" : josa(a.name, "은", "는")} ${leftText}. 이번 달은 ${now.daysLeft}일 남았어요.`;
    sent += await sendToSubs(db, subs ?? [], {
      title, body, tag: `budget-${a.key ?? "total"}`, url: isTotal ? "/" : `/stats/category/${a.key}?m=${now.month}`,
    });
  }
  return json({ sent, alerts: alerts.length });
}
