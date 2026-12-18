import type { Metadata } from "next";
import { Suspense } from "react";
import { XianyuView } from "@/features/xianyu/components/xianyu-view";
import XianyuLoading from "./loading";

export const metadata: Metadata = {
  title: "闲鱼运营",
};

export default async function XianyuPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string }>;
}) {
  const { view } = await searchParams;
  return (
    <Suspense fallback={<XianyuLoading />}>
      <XianyuView
        key={view ?? "local"}
        initialView={view === "catalog" ? "catalog" : "local"}
      />
    </Suspense>
  );
}
