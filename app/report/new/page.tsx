"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ErrorBanner, Loading } from "@/components/ui";
import { api, type ApiError } from "@/lib/api";
import { RoleGate, useApiErrorHandler } from "@/lib/session";

/** Creates a blank draft, then opens the shared report form at /report/[draftId]. */
export default function NewReportPage() {
  return <RoleGate roles={["customer"]}>{() => <CreateDraft />}</RoleGate>;
}

function CreateDraft() {
  const router = useRouter();
  const handleErr = useApiErrorHandler();
  const [error, setError] = useState<ApiError | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    api.createDraft().then(
      (d) => router.replace(`/report/${encodeURIComponent(d.id)}`),
      (e) => setError(handleErr(e)),
    );
  }, [router, handleErr]);

  return error ? <ErrorBanner error={error} /> : <Loading label="Starting a new report…" />;
}
