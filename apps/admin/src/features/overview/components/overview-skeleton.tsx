import {
  Card,
  CardAction,
  CardContent,
  CardFooter,
  CardHeader,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { BarGraphSkeleton } from "./bar-graph-skeleton";
import { PieGraphSkeleton } from "./pie-graph-skeleton";
import { RecentSalesSkeleton } from "./recent-sales-skeleton";

export function OverviewSkeleton() {
  return (
    <div role="status" aria-label="统计数据加载中" className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <Card key={index}>
            <CardHeader>
              <Skeleton className="h-4 w-24" />
              <Skeleton className="mt-2 h-8 w-32" />
              <CardAction>
                <Skeleton className="h-5 w-16 rounded-full" />
              </CardAction>
            </CardHeader>
            <CardFooter>
              <Skeleton className="h-3 w-36" />
            </CardFooter>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <Card key={index} className="py-4 shadow-none">
            <CardContent className="space-y-2 px-4">
              <Skeleton className="h-3.5 w-16" />
              <Skeleton className="h-6 w-20" />
              <Skeleton className="h-3 w-28" />
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-7">
        <BarGraphSkeleton className="lg:col-span-4" />
        <PieGraphSkeleton className="lg:col-span-3" />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        {Array.from({ length: 3 }).map((_, index) => (
          <RecentSalesSkeleton key={index} />
        ))}
      </div>
    </div>
  );
}
