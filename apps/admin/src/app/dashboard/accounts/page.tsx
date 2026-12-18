import type { Metadata } from "next";
import { Suspense } from "react";
import { AccountsView } from "@/features/accounts/components/accounts-view";

export const metadata: Metadata = {
  title: "账号管理",
};

export default function AccountsPage() {
  return (
    <Suspense fallback={null}>
      <AccountsView />
    </Suspense>
  );
}
