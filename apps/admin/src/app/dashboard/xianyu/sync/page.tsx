import type { Metadata } from "next";
import { Suspense } from "react";
import { XianyuSyncView } from "@/features/xianyu/components/xianyu-sync-view";
import XianyuSyncLoading from "./loading";

export const metadata: Metadata = {
  title: "同步日志",
};

export default function XianyuSyncPage() {
  return (
    <Suspense fallback={<XianyuSyncLoading />}>
      <XianyuSyncView />
    </Suspense>
  );
}
