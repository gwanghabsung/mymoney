"use client";

export type Theme = "system" | "light" | "dark";
export const THEME_KEY = "theme";

/** 화면이 그려지기 전에 html 에 붙일 코드. app/layout.tsx 의 <head> 에서 한 번 실행한다. */
export const THEME_SCRIPT =
  `try{var t=localStorage.getItem("${THEME_KEY}");if(t==="dark"||t==="light")document.documentElement.setAttribute("data-theme",t)}catch(e){}`;

export function readTheme(): Theme {
  try {
    const t = localStorage.getItem(THEME_KEY);
    return t === "dark" || t === "light" ? t : "system";
  } catch {
    return "system";
  }
}

/** 기기마다 따로 기억한다 (이 폰은 어둡게, 컴퓨터는 밝게 처럼) */
export function applyTheme(t: Theme) {
  const root = document.documentElement;
  if (t === "system") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", t);
  try {
    if (t === "system") localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, t);
  } catch {
    /* 저장을 못 해도 이번 화면에는 적용된다 */
  }
}
