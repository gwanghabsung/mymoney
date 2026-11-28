import { ClientOnly } from "@/components/ClientOnly";
import { Home } from "@/components/screens/Home";

export default function Page() {
  return <ClientOnly><Home /></ClientOnly>;
}
