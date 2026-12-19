import React from "react";
import { cn } from "@/lib/utils";
import { Heading } from "../ui/heading";
import { ForbiddenState } from "@/components/status-states";

export function PageSkeleton() {
  return (
    <div
      role="status"
      aria-label="页面加载中"
      className="flex flex-1 animate-pulse flex-col gap-4"
    >
      <div className="flex flex-col gap-2">
        <div className="bg-muted h-8 w-64 rounded-md" />
        <div className="bg-muted h-4 w-96 max-w-full rounded-md" />
      </div>
      <div className="bg-muted mt-2 h-[50vh] w-full rounded-xl" />
    </div>
  );
}

export default function PageContainer({
  children,
  className,
  isLoading = false,
  access = true,
  accessFallback,
  pageTitle,
  pageDescription,
  pageHeaderAction,
}: {
  children: React.ReactNode;
  className?: string;
  isLoading?: boolean;
  access?: boolean;
  accessFallback?: React.ReactNode;
  pageTitle?: string;
  pageDescription?: string;
  pageHeaderAction?: React.ReactNode;
}) {
  if (!access) {
    return (
      <div
        role="status"
        className="flex flex-1 items-center justify-center p-4 md:px-6"
      >
        {accessFallback ?? <ForbiddenState className="py-16" />}
      </div>
    );
  }

  const content = isLoading ? <PageSkeleton /> : children;
  const hasHeader = pageTitle || pageHeaderAction;

  return (
    <div className={cn("flex min-w-0 flex-1 flex-col p-4 md:p-6", className)}>
      {hasHeader && (
        <div className="mb-6 flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
          <Heading
            title={pageTitle ?? ""}
            description={pageDescription ?? ""}
          />
          {pageHeaderAction && (
            <div className="flex w-full flex-wrap gap-2 sm:w-auto">
              {pageHeaderAction}
            </div>
          )}
        </div>
      )}
      {content}
    </div>
  );
}
