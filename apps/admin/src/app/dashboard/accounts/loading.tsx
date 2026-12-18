import { DataTableSkeleton } from "@/components/data-table/data-table-skeleton";
import { Skeleton } from "@/components/ui/skeleton";

export default function AccountsLoading() {
  return (
    <div className="flex flex-1 flex-col gap-6 p-4 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <Skeleton className="h-8 w-32" />
          <Skeleton className="h-4 w-80 max-w-full" />
        </div>
        <Skeleton className="h-9 w-24 rounded-md" />
      </div>
      <DataTableSkeleton
        columnCount={10}
        rowCount={10}
        filterCount={4}
        cellWidths={[
          "260px",
          "96px",
          "104px",
          "96px",
          "108px",
          "116px",
          "160px",
          "160px",
          "120px",
          "148px",
        ]}
      />
    </div>
  );
}
