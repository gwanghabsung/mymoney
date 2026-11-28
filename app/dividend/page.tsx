import { ClientOnly } from "@/components/ClientOnly";
import { Placeholder } from "@/components/screens/Settings";

export default function Page() {
  return <ClientOnly><Placeholder title="배당" body="배당 목표와 이번 달 살 금액은 다음 단계에서 만들어요." /></ClientOnly>;
}
