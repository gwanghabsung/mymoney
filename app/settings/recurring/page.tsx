import { ClientOnly } from "@/components/ClientOnly";
import { Recurring } from "@/components/screens/Recurring";

export default function Page() {
  return <ClientOnly><Recurring /></ClientOnly>;
}
