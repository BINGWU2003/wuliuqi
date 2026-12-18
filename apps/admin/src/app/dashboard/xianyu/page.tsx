import type { Metadata } from "next";
import { Suspense } from "react";
import { XianyuPendingView } from "@/features/xianyu/components/xianyu-pending-view";
import XianyuLoading from "./loading";

export const metadata: Metadata = {
  title: "待审核商品",
};

export default function XianyuPage() {
  return (
    <Suspense fallback={<XianyuLoading />}>
      <XianyuPendingView />
    </Suspense>
  );
}
