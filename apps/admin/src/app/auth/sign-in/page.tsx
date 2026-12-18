import type { Metadata } from "next";
import { Suspense } from "react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { SignInView } from "@/features/auth/components/sign-in-view";

export const metadata: Metadata = {
  title: "登录",
};

function SignInSkeleton() {
  return (
    <div
      role="status"
      aria-label="登录页面加载中"
      className="grid min-h-dvh lg:grid-cols-2"
    >
      <div className="hidden bg-zinc-950 p-10 lg:flex lg:flex-col lg:justify-between">
        <Skeleton className="h-9 w-36 bg-zinc-800" />
        <div className="space-y-4">
          <Skeleton className="h-6 w-36 rounded-full bg-zinc-800" />
          <Skeleton className="h-10 w-80 bg-zinc-800" />
          <Skeleton className="h-4 w-72 bg-zinc-800" />
        </div>
        <Skeleton className="h-3.5 w-48 bg-zinc-800" />
      </div>
      <div className="bg-background flex items-center justify-center p-6 sm:p-10">
        <Card className="w-full max-w-sm">
          <CardHeader className="space-y-2">
            <Skeleton className="h-6 w-28" />
            <Skeleton className="h-4 w-48" />
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Skeleton className="h-4 w-16" />
              <Skeleton className="h-9 w-full" />
            </div>
            <div className="space-y-2">
              <Skeleton className="h-4 w-16" />
              <Skeleton className="h-9 w-full" />
            </div>
            <Skeleton className="h-9 w-full" />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function SignInPage() {
  return (
    <Suspense fallback={<SignInSkeleton />}>
      <SignInView />
    </Suspense>
  );
}
