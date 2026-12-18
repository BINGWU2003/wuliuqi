import type { Metadata } from "next";
import { authorizeInput } from "@wuliuqi/validators";
import PageContainer from "@/components/layout/page-container";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Icons } from "@/components/icons";
import { PlatformView } from "@/features/platform/components/platform-view";

export const metadata: Metadata = {
  title: "开放平台",
};

export default async function PlatformPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const q = await searchParams;
  const auth =
    q.response_type || q.client_id ? authorizeInput.safeParse(q) : null;
  if (auth && !auth.success) {
    return (
      <PageContainer pageTitle="开放平台" pageDescription="CLI 与设备授权">
        <Alert variant="destructive">
          <Icons.alertCircle className="size-4" />
          <AlertTitle>授权参数无效</AlertTitle>
          <AlertDescription>
            授权请求参数不完整或已过期，请从五六七 CLI 重新发起登录。
          </AlertDescription>
        </Alert>
      </PageContainer>
    );
  }
  return (
    <PlatformView
      request={auth?.data}
      approval={typeof q.approval === "string" ? q.approval : undefined}
      device={q.device === "1"}
    />
  );
}
