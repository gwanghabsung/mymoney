import { ClientOnly } from "@/components/ClientOnly";
import { BudgetEdit } from "@/components/screens/BudgetEdit";

export default function Page() {
  return <ClientOnly><BudgetEdit /></ClientOnly>;
}
