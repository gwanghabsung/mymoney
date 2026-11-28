import { Suspense } from "react";
import { ClientOnly } from "@/components/ClientOnly";
import { CategoryDetail } from "@/components/screens/CategoryDetail";

// id 는 요청 때 정해지는 값이라 Suspense 안에서 읽는다 (Cache Components 규칙)
export default function Page({ params }: PageProps<"/stats/category/[id]">) {
  return (
    <Suspense fallback={<main className="page" />}>
      {params.then(({ id }) => <ClientOnly><CategoryDetail id={id} /></ClientOnly>)}
    </Suspense>
  );
}
