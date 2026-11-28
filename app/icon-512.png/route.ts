import { appIcon } from "@/lib/app-icon";

// manifest(설치 화면)에서 쓰는 512px 아이콘
export function GET() {
  return appIcon(512);
}
