import { appIcon } from "@/lib/app-icon";

// manifest 와 알림에서 쓰는 192px 아이콘
export function GET() {
  return appIcon(192);
}
