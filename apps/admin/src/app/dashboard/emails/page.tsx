import type { Metadata } from "next";
import { Suspense } from "react";
import { EmailsView } from "@/features/emails/components/emails-view";
import EmailsLoading from "./loading";

export const metadata: Metadata = {
  title: "邮箱管理",
};

export default function EmailsPage() {
  return (
    <Suspense fallback={<EmailsLoading />}>
      <EmailsView />
    </Suspense>
  );
}
