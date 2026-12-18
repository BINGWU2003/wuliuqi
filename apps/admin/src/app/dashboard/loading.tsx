import { PageSkeleton } from "@/components/layout/page-container";

export default function DashboardLoading() {
  return (
    <div className="flex flex-1 flex-col p-4 md:p-6">
      <PageSkeleton />
    </div>
  );
}
