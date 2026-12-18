import { authorizeInput } from "@wuliuqi/validators";
import { Platform } from "@/components/platform";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const q = await searchParams;
  const auth =
    q.response_type || q.client_id ? authorizeInput.safeParse(q) : null;
  if (auth && !auth.success) return <p>授权参数无效，请从 CLI 重新登录。</p>;
  return (
    <Platform
      request={auth?.data}
      approval={typeof q.approval === "string" ? q.approval : undefined}
      device={q.device === "1"}
    />
  );
}
