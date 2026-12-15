import { Suspense } from "react";
import { Loading } from "@/components/ui";
import ReportForm from "./ReportForm";

// Server wrapper: with Cache Components, reading route params must sit inside Suspense.
export default function Page({ params }: PageProps<"/report/[draftId]">) {
  return (
    <Suspense fallback={<Loading />}>
      <ReportForm params={params} />
    </Suspense>
  );
}
