import type { Metadata } from "next";
import { Suspense } from "react";
import { XianyuShopsView } from "@/features/xianyu/components/xianyu-shops-view";
import XianyuShopsLoading from "./loading";

export const metadata: Metadata = {
  title: "店铺管理",
};

export default function XianyuShopsPage() {
  return (
    <Suspense fallback={<XianyuShopsLoading />}>
      <XianyuShopsView />
    </Suspense>
  );
}
