import { Suspense } from "react";
import { ClientOnly } from "@/components/ClientOnly";
import { UtilityItem } from "@/components/screens/Utility";

// id 는 요청 때 정해지는 값이라 Suspense 안에서 읽는다 (Cache Components 규칙)
export default function Page({ params }: PageProps<"/settings/recurring/item/[id]">) {
  return (
    <Suspense fallback={<main className="page" />}>
      {params.then(({ id }) => <ClientOnly><UtilityItem id={id} /></ClientOnly>)}
    </Suspense>
  );
}
