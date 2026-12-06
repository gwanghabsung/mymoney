// 금액·날짜 표시. 앱은 한국 시간 기준이고 기기 시간대도 한국이라고 가정한다.

export const won = (n: number) => Math.round(n).toLocaleString("ko-KR");
/** 달러는 센트까지 적는다. "12.34", "1,205.00" */
export const usd = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** 10만 원 넘으면 "55만"처럼 줄임 (달력 칸, 그래프 눈금) */
export const short = (n: number) =>
  Math.abs(n) >= 100000 ? `${Math.round(n / 10000).toLocaleString("ko-KR")}만` : won(n);

/** 12000 -> "만 2천 원" */
export function readKorean(n: number): string {
  if (!n) return "";
  const units: [number, string][] = [
    [100000000, "억"],
    [10000, "만"],
  ];
  const small = (v: number) => {
    const parts: string[] = [];
    const th = Math.floor(v / 1000), hu = Math.floor((v % 1000) / 100), te = Math.floor((v % 100) / 10), on = v % 10;
    if (th) parts.push(`${th === 1 ? "" : th}천`);
    if (hu) parts.push(`${hu === 1 ? "" : hu}백`);
    if (te) parts.push(`${te === 1 ? "" : te}십`);
    if (on) parts.push(`${on}`);
    return parts.join("");
  };
  const out: string[] = [];
  let rest = n;
  for (const [u, name] of units) {
    const q = Math.floor(rest / u);
    if (q) out.push(`${q === 1 && name === "만" ? "" : q.toLocaleString("ko-KR")}${name}`);
    rest %= u;
  }
  if (rest) out.push(small(rest));
  return `${out.join(" ")} 원`;
}

export const DAY_NAMES = ["일", "월", "화", "수", "목", "금", "토"];

export const pad = (n: number) => String(n).padStart(2, "0");

/** "2026-11" */
export const monthKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
export const parseMonth = (m: string) => {
  const [y, mo] = m.split("-").map(Number);
  return { y, m: mo };
};
export const addMonths = (m: string, delta: number) => {
  const { y, m: mo } = parseMonth(m);
  return monthKey(new Date(y, mo - 1 + delta, 1));
};
export const monthStart = (m: string) => {
  const { y, m: mo } = parseMonth(m);
  return new Date(y, mo - 1, 1);
};
export const daysInMonth = (m: string) => {
  const { y, m: mo } = parseMonth(m);
  return new Date(y, mo, 0).getDate();
};
/** "YYYY-MM-DD" (기기 시간 기준) */
export const dateKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const monthLabel = (m: string) => `${parseMonth(m).m}월`;
export const hhmm = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
export const dayLabel = (d: Date) => `${d.getDate()}일 ${DAY_NAMES[d.getDay()]}요일`;

/** 받침에 맞는 조사: josa("통장", "을", "를") -> "통장을" */
export function josa(word: string, withBatchim: string, without: string) {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  const has = code >= 0 && code <= 11171 ? code % 28 !== 0 : false;
  return `${word}${has ? withBatchim : without}`;
}

/** 숫자만 남기기 ("12,000원" -> 12000) */
export const onlyDigits = (s: string) => Number(s.replace(/[^\d]/g, "")) || 0;
