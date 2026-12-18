import type { Metadata } from "next";
import { OverviewView } from "@/features/overview/components/overview-view";

export const metadata: Metadata = {
  title: "业务统计",
};

export default function OverviewPage() {
  return <OverviewView />;
}
