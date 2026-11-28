import { ClientOnly } from "@/components/ClientOnly";
import { Placeholder } from "@/components/screens/Settings";

export default function Page() {
  return <ClientOnly><Placeholder title="자동기록" body="문자·붙여넣기 자동기록은 다음 단계에서 만들어요." /></ClientOnly>;
}
