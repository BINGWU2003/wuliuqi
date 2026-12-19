import type { Metadata } from "next";
import { Suspense } from "react";
import { XianyuSyncDetailsView } from "@/features/xianyu/components/xianyu-sync-details-view";
import { PageSkeleton } from "@/components/layout/page-container";

export const metadata: Metadata = { title: "站内提醒" };

export default function XianyuAlertsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <XianyuSyncDetailsView section="alerts" />
    </Suspense>
  );
}
