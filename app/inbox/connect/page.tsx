import { ClientOnly } from "@/components/ClientOnly";
import { Connect } from "@/components/screens/Connect";

export default function Page() {
  return <ClientOnly><Connect /></ClientOnly>;
}
