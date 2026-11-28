import { ClientOnly } from "@/components/ClientOnly";
import { Settings } from "@/components/screens/Settings";

export default function Page() {
  return <ClientOnly><Settings /></ClientOnly>;
}
