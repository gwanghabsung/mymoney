"use client";

import { useCallback, useEffect, useState } from "react";
import { saveSettings, useSettings } from "@/lib/data";
import { callApi, pushState, turnOffPush, turnOnPush, type PushState } from "@/lib/push-client";
import { IconTile } from "../Icon";
import { Switch, useBusy, useToast } from "../ui";

const HOURS = [18, 19, 20, 21, 22, 23];

/** 설정 > 알림: 이 기기 알림 켜기, 예산 단계, 밤 기록 알림 */
export function NotifySettings() {
  const { data: s } = useSettings();
  const toast = useToast();
  const save = (patch: Parameters<typeof saveSettings>[0]) => saveSettings(patch).catch(() => toast("저장하지 못했어요. 다시 해 주세요."));
  const thresholds = s?.thresholds ?? [50, 75, 90];

  return (
    <>
      <p className="set-title">알림</p>
      <div className="set">
        <DeviceRow />
        <div className="row">
          <IconTile name="target" color="#a86500" small />
          <span className="main"><span className="t">예산 알림</span><span className="s">이만큼 쓰면 한 번씩 알려 드려요</span></span>
          <Switch on={!!s?.budget_alerts} label="예산 알림" onChange={(v) => save({ budget_alerts: v })} />
        </div>
        {s?.budget_alerts && (
          <div className="chips wrap" style={{ padding: "0 0 14px 46px" }}>
            {[50, 75, 90].map((t) => {
              const on = thresholds.includes(t);
              return (
                <button key={t} type="button" className={`chip soft${on ? " on" : ""}`} aria-pressed={on}
                  onClick={() => save({ thresholds: on ? thresholds.filter((x) => x !== t) : [...thresholds, t].sort((a, b) => a - b) })}>
                  {t}%
                </button>
              );
            })}
          </div>
        )}
        <div className="row" style={{ borderTop: "1px solid var(--line)" }}>
          <IconTile name="moon-star" color="#1e3a64" small />
          <span className="main">
            <span className="t">매일 밤 기록 알림</span>
            <span className="s">오늘 아무것도 안 적었을 때만 보내요</span>
          </span>
          <Switch on={!!s?.nightly_reminder} label="매일 밤 기록 알림" onChange={(v) => save({ nightly_reminder: v })} />
        </div>
        {s?.nightly_reminder && (
          <div className="chips wrap" style={{ padding: "0 0 14px 46px" }}>
            {HOURS.map((h) => (
              <button key={h} type="button" className={`chip soft${s.reminder_hour === h ? " on" : ""}`} aria-pressed={s.reminder_hour === h}
                onClick={() => save({ reminder_hour: h })}>
                밤 {h - 12}시
              </button>
            ))}
          </div>
        )}
        <div className="row" style={{ borderTop: "1px solid var(--line)" }}>
          <IconTile name="sparkles" color="#7a5fb0" small />
          <span className="main">
            <span className="t">월간 리포트 알림</span>
            <span className="s">매달 1일 아침, 지난달 리포트가 나오면</span>
          </span>
          <Switch on={s?.report_alert !== false} label="월간 리포트 알림" onChange={(v) => save({ report_alert: v })} />
        </div>
      </div>
    </>
  );
}

function DeviceRow() {
  const [state, setState] = useState<PushState | null>(null);
  const { busy, run } = useBusy();
  const toast = useToast();
  const refresh = useCallback(() => { pushState().then(setState).catch(() => setState("unsupported")); }, []);
  useEffect(() => { refresh(); }, [refresh]);

  async function on() {
    const ok = await run(async () => {
      try { await turnOnPush(); }
      catch (e) {
        if ((e as Error).message === "denied") { refresh(); throw new Error("막힘"); }
        throw e;
      }
    }, "알림을 켜지 못했어요. 다시 해 주세요.");
    refresh();
    if (ok) toast("이 기기에서 알림을 받아요");
  }
  async function test() {
    await run(async () => {
      const r = await callApi<{ sent: number }>("/api/push/test");
      toast(r.sent ? "시험 알림을 보냈어요" : "보낼 기기가 없어요. 알림을 다시 켜 주세요");
    }, "시험 알림을 보내지 못했어요");
  }
  async function off() {
    const ok = await run(turnOffPush, "끄지 못했어요");
    refresh();
    if (ok) toast("이 기기에서는 알림을 안 받아요");
  }

  const text: Record<PushState, [string, string]> = {
    "no-key": ["알림 준비가 아직 안 됐어요", "서버에 알림 키를 넣어야 해요. README 의 알림 설정을 봐 주세요"],
    unsupported: ["이 브라우저는 알림을 못 받아요", "아이폰 사파리, 크롬, 엣지에서 열어 주세요"],
    "need-install": ["홈 화면에 추가하면 알림을 켤 수 있어요", "사파리 아래 공유 버튼 > 홈 화면에 추가 > 추가된 가계부 앱으로 열기"],
    denied: ["알림이 막혀 있어요", "아이폰 설정 > 알림 > 가계부에서 허용으로 바꿔 주세요"],
    off: ["이 기기 알림", "켜면 예산 알림과 밤 기록 알림이 와요"],
    on: ["이 기기에서 알림을 받아요", "알림이 안 오면 시험 알림으로 확인해 보세요"],
  };
  const [t, sub] = state ? text[state] : ["이 기기 알림", "확인하고 있어요"];

  return (
    <div className="row">
      <IconTile name={state === "on" ? "bell-ring" : "bell"} color="#4d7fa8" small />
      <span className="main"><span className="t">{t}</span><span className="s" style={{ whiteSpace: "normal" }}>{sub}</span></span>
      {state === "off" && <button type="button" className="btn m primary" onClick={on} disabled={busy}>켜기</button>}
      {state === "on" && (
        <span style={{ display: "flex", gap: 6 }}>
          <button type="button" className="btn m tint" onClick={test} disabled={busy}>시험 알림</button>
          <button type="button" className="btn m soft" onClick={off} disabled={busy}>끄기</button>
        </span>
      )}
    </div>
  );
}
