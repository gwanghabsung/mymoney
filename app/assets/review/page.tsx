import { ClientOnly } from "@/components/ClientOnly";
import { AssetReviewScreen } from "@/components/screens/AssetReview";

export default function Page() {
  return <ClientOnly><AssetReviewScreen /></ClientOnly>;
}
