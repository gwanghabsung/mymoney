import { ClientOnly } from "@/components/ClientOnly";
import { Assets } from "@/components/screens/Assets";

export default function Page() {
  return <ClientOnly><Assets /></ClientOnly>;
}
