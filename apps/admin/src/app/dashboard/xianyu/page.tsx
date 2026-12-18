import type { Metadata } from "next";
import { mockEnabled } from "@wuliuqi/xianyu";
import { XianyuView } from "@/features/xianyu/components/xianyu-view";

export const metadata: Metadata = {
  title: "闲鱼运营",
};

export default async function XianyuPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string }>;
}) {
  const { view } = await searchParams;
  const mock = mockEnabled();
  return (
    <XianyuView
      mock={mock}
      initialView={
        view === "publications" || view === "local" ? view : "catalog"
      }
    />
  );
}
