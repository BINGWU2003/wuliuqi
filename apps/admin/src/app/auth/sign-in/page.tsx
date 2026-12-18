import type { Metadata } from "next";
import { Suspense } from "react";
import { SignInView } from "@/features/auth/components/sign-in-view";

export const metadata: Metadata = {
  title: "登录",
};

export default function SignInPage() {
  return (
    <Suspense fallback={null}>
      <SignInView />
    </Suspense>
  );
}
