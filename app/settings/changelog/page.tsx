import { ClientOnly } from "@/components/ClientOnly";
import { Changelog } from "@/components/screens/Changelog";

export default function Page() {
  return <ClientOnly><Changelog /></ClientOnly>;
}
