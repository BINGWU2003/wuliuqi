import type { Metadata } from "next";
import { Suspense } from "react";
import { EmailsView } from "@/features/emails/components/emails-view";

export const metadata: Metadata = {
  title: "邮箱管理",
};

export default function EmailsPage() {
  return (
    <Suspense fallback={null}>
      <EmailsView />
    </Suspense>
  );
}
