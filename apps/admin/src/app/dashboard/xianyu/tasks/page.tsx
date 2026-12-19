import type { Metadata } from "next";
import { Suspense } from "react";
import { XianyuSyncDetailsView } from "@/features/xianyu/components/xianyu-sync-details-view";
import { PageSkeleton } from "@/components/layout/page-container";

export const metadata: Metadata = { title: "同步任务" };

export default function XianyuTasksPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <XianyuSyncDetailsView section="tasks" />
    </Suspense>
  );
}
