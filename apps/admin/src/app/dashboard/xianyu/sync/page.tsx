import type { Metadata } from "next";
import { XianyuSyncView } from "@/features/xianyu/components/xianyu-sync-view";

export const metadata: Metadata = {
  title: "闲鱼同步中心",
};

export default function XianyuSyncPage() {
  return <XianyuSyncView />;
}
