import { ClientOnly } from "@/components/ClientOnly";
import { Products } from "@/components/screens/Products";

export default function Page() {
  return <ClientOnly><Products /></ClientOnly>;
}
