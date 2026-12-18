"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import PageContainer from "@/components/layout/page-container";
import { ErrorState } from "@/components/status-states";

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const retry = () => {
    startTransition(() => {
      router.refresh();
      reset();
    });
  };

  return (
    <PageContainer>
      <ErrorState
        className="py-16"
        digest={error.digest}
        onRetry={retry}
        retrying={isPending}
      />
    </PageContainer>
  );
}
