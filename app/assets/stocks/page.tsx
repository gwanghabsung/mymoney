import { ClientOnly } from "@/components/ClientOnly";
import { Stocks } from "@/components/screens/Stocks";

export default function Page() {
  return <ClientOnly><Stocks /></ClientOnly>;
}
