// Tailwind v4 를 잇는 길. Next 문서가 권하는 방식이다.
// 예전에는 next.config.ts 의 turbopack.rules 로 @tailwindcss/turbopack 을 걸었는데,
// 그 길에서는 Vercel 빌드 캐시가 globals.css 변경을 놓쳐 옛 스타일시트가 배포됐다.
const config = {
  plugins: {
    "@tailwindcss/postcss": {},
  },
};

export default config;
