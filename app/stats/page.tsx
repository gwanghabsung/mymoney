import { ClientOnly } from "@/components/ClientOnly";
import { Stats } from "@/components/screens/Stats";

export default function Page() {
  return <ClientOnly><Stats /></ClientOnly>;
}
