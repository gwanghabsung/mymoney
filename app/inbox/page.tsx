import { ClientOnly } from "@/components/ClientOnly";
import { Inbox } from "@/components/screens/Inbox";

export default function Page() {
  return <ClientOnly><Inbox /></ClientOnly>;
}
