import { Skeleton } from "@/components/ui/skeleton";
import { PlatformSkeleton } from "@/features/platform/components/platform-view";

export default function PlatformLoading() {
  return (
    <div className="flex flex-1 flex-col gap-6 p-4 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <Skeleton className="h-8 w-32" />
          <Skeleton className="h-4 w-80 max-w-full" />
        </div>
        <Skeleton className="h-9 w-20 rounded-md" />
      </div>
      <PlatformSkeleton />
    </div>
  );
}
