import { Skeleton } from "@/components/ui/skeleton";
import { XianyuSyncSkeleton } from "@/features/xianyu/components/xianyu-sync-view";

export default function XianyuSyncLoading() {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 p-4 md:px-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <Skeleton className="h-8 w-32" />
        <Skeleton className="h-8 w-24 rounded-md" />
      </div>
      <XianyuSyncSkeleton />
    </div>
  );
}
