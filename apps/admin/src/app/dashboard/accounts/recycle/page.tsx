import type { Metadata } from "next";
import { Suspense } from "react";
import { RecycleView } from "@/features/accounts/components/recycle-view";

export const metadata: Metadata = {
  title: "回收站",
};

export default function AccountsRecyclePage() {
  return (
    <Suspense fallback={null}>
      <RecycleView />
    </Suspense>
  );
}
