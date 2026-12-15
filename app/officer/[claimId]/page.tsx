import { Suspense } from "react";
import { Loading } from "@/components/ui";
import OfficerClaim from "./OfficerClaim";

export default function Page({ params }: PageProps<"/officer/[claimId]">) {
  return (
    <Suspense fallback={<Loading />}>
      <OfficerClaim params={params} />
    </Suspense>
  );
}
