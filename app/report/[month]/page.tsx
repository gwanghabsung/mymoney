import { Suspense } from "react";
import { ClientOnly } from "@/components/ClientOnly";
import { Report } from "@/components/screens/Report";

// month 는 요청 때 정해지는 값이라 Suspense 안에서 읽는다 (Cache Components 규칙)
export default function Page({ params }: PageProps<"/report/[month]">) {
  return (
    <Suspense fallback={<main className="page" />}>
      {params.then(({ month }) => <ClientOnly><Report month={month} /></ClientOnly>)}
    </Suspense>
  );
}
