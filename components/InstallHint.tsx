"use client";

import { useEffect, useState } from "react";
import { isIOS, isStandalone } from "@/lib/push-client";
import { Icon, IconTile } from "./Icon";

const KEY = "install-hint-closed";

/** 아이폰 사파리로 열었을 때만 홈 화면에 추가하는 법을 한 번 알려 준다 */
export function InstallHint() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    let closed = false;
    try { closed = localStorage.getItem(KEY) === "1"; } catch { /* 저장소를 못 써도 보여 주기만 함 */ }
    // 기기 정보는 화면이 뜬 뒤에야 알 수 있어서 여기서 정한다
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setShow(isIOS() && !isStandalone() && !closed);
  }, []);
  if (!show) return null;
  const close = () => {
    setShow(false);
    try { localStorage.setItem(KEY, "1"); } catch { /* 무시 */ }
  };
  return (
    <div className="notice" role="note" style={{ alignItems: "flex-start" }}>
      <IconTile name="share" color="#1e3a64" small />
      <span style={{ flex: 1 }}>
        <span style={{ display: "block", fontSize: 15, fontWeight: 600 }}>홈 화면에 추가하면 앱처럼 쓸 수 있어요</span>
        <span style={{ display: "block", fontSize: 13, color: "var(--ink2)", marginTop: 4, lineHeight: 1.55 }}>
          사파리 아래 공유 버튼을 누르고 &apos;홈 화면에 추가&apos;를 고르세요. 알림도 그 앱에서 켤 수 있어요.
        </span>
      </span>
      <button type="button" className="icon-btn" aria-label="안내 닫기" onClick={close} style={{ width: 32, height: 32, marginTop: -4 }}>
        <Icon name="x" />
      </button>
    </div>
  );
}
