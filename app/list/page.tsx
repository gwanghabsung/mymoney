import { ClientOnly } from "@/components/ClientOnly";
import { ListScreen } from "@/components/screens/ListScreen";

export default function Page() {
  return <ClientOnly><ListScreen /></ClientOnly>;
}
