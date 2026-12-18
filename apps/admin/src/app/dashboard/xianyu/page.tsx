import type { Metadata } from "next";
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
  return (
    <XianyuView
      key={view ?? "local"}
      initialView={view === "catalog" ? view : "local"}
    />
  );
}
