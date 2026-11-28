"use client";

import { Suspense, use } from "react";
import { browser } from "react-dom";

function Gate({ children }: { children: React.ReactNode }) {
  use(browser("오늘 날짜와 로그인 정보는 기기에만 있어요"));
  return children;
}

/**
 * 화면 내용은 "오늘 날짜"와 기기에 저장된 로그인에 기대서 서버에서 미리 그리지 않는다.
 * 서버는 빈 화면 틀만 내려 주고, 브라우저에서 바로 그린다.
 */
export function ClientOnly({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<main className="page" aria-busy="true" />}>
      <Gate>{children}</Gate>
    </Suspense>
  );
}
