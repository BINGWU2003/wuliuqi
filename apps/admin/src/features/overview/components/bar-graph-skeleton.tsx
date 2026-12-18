import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

const heights = [
  "h-[55%]",
  "h-[70%]",
  "h-[60%]",
  "h-[80%]",
  "h-full",
  "h-[65%]",
  "h-[58%]",
];

export function BarGraphSkeleton({ className }: { className?: string }) {
  return (
    <Card className={className ? `h-full ${className}` : "h-full"}>
      <CardHeader>
        <Skeleton className="h-5 w-36" />
        <Skeleton className="h-4 w-56" />
      </CardHeader>
      <CardContent>
        <div className="flex h-[280px] items-end gap-3 pt-4 pb-6">
          {heights.map((height, i) => (
            <Skeleton key={i} className={`flex-1 rounded-sm ${height}`} />
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
