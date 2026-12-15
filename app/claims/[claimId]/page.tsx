import { Suspense } from "react";
import { Loading } from "@/components/ui";
import ClaimTracker from "./ClaimTracker";

export default function Page({ params, searchParams }: PageProps<"/claims/[claimId]">) {
  return (
    <Suspense fallback={<Loading />}>
      <ClaimTracker params={params} searchParams={searchParams} />
    </Suspense>
  );
}
