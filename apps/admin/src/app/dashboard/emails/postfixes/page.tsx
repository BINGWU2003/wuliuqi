import type { Metadata } from "next";
import { EmailPostfixesView } from "@/features/emails/components/email-postfixes-view";

export const metadata: Metadata = {
  title: "邮箱后缀管理",
};

export default function EmailPostfixesPage() {
  return <EmailPostfixesView />;
}
