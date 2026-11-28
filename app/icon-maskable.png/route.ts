import { appIcon } from "@/lib/app-icon";

// 안드로이드가 동그랗게 잘라도 마크가 안 잘리게 여백을 더 둔 아이콘
export function GET() {
  return appIcon(512, { safe: true });
}
