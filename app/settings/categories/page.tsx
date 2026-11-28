import { ClientOnly } from "@/components/ClientOnly";
import { Categories } from "@/components/screens/Categories";

export default function Page() {
  return <ClientOnly><Categories /></ClientOnly>;
}
