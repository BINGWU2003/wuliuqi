"use client";

import { Icons } from "@/components/icons";
import { Button } from "@/components/ui/button";

export function GoBackButton({
  variant = "outline",
}: {
  variant?: "outline" | "ghost";
}) {
  return (
    <Button variant={variant} onClick={() => window.history.back()}>
      <Icons.chevronLeft />
      返回上一页
    </Button>
  );
}
