import { ClientOnly } from "@/components/ClientOnly";
import { Dividend } from "@/components/screens/Dividend";

export default function Page() {
  return <ClientOnly><Dividend /></ClientOnly>;
}
