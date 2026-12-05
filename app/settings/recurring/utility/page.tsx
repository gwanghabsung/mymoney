import { ClientOnly } from "@/components/ClientOnly";
import { UtilityScreen } from "@/components/screens/Utility";

export default function Page() {
  return <ClientOnly><UtilityScreen /></ClientOnly>;
}
