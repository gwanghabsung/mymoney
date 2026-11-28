import { ClientOnly } from "@/components/ClientOnly";
import { MyPage } from "@/components/screens/MyPage";

export default function Page() {
  return <ClientOnly><MyPage /></ClientOnly>;
}
