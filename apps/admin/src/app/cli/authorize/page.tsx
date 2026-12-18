import { authorizeInput, permissionList } from "@wuliuqi/validators";
import { pendingLogin } from "@wuliuqi/domain";
import { requireAdminSession } from "@/lib/session";
import { Consent } from "./consent";
export const metadata = { title: "授权五六七 CLI", referrer: "no-referrer" };
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const result = authorizeInput.safeParse(await searchParams);
  if (!result.success)
    return (
      <main className="p-10 text-center">
        授权链接无效，请重新运行 wlq login。
      </main>
    );
  const user = await requireAdminSession();
  const pending = await pendingLogin(user.id, result.data);
  return (
    <Consent
      key={result.data.state}
      email={user.email}
      request={result.data}
      existing={
        pending
          ? {
              id: pending.id,
              permissions: permissionList.parse(pending.permissions),
            }
          : undefined
      }
    />
  );
}
