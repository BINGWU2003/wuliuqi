"use client";

import { DEFAULT_GAME_KEY, GAME_KEY } from "@wuliuqi/types";
import type { GameKey } from "@wuliuqi/types";
import { Badge } from "@wuliuqi/ui/components/badge";
import { Button } from "@wuliuqi/ui/components/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@wuliuqi/ui/components/sheet";
import { preventOutsideDismiss } from "@wuliuqi/ui/lib/modal-interactions";
import { X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { EmailForm } from "@/components/email-form";

export function EmailEditModal({
  emailId,
  initialGameKey = DEFAULT_GAME_KEY,
}: {
  emailId: number | null;
  initialGameKey?: GameKey;
}) {
  const router = useRouter();
  const [formBusy, setFormBusy] = useState(false);
  const gameLabel = initialGameKey === GAME_KEY.sanguosha ? "三国杀" : "CODM";

  function closeModal() {
    if (formBusy) {
      return;
    }

    router.back();
  }

  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open && !formBusy) {
          closeModal();
        }
      }}
    >
      <SheetContent
        className="flex h-[100dvh] w-full max-w-none flex-col gap-0 border-l border-border bg-background p-0 sm:max-w-lg"
        side="right"
        onFocusOutside={preventOutsideDismiss}
        onInteractOutside={preventOutsideDismiss}
        onPointerDownOutside={preventOutsideDismiss}
      >
        <div className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-border bg-sidebar px-4 sm:px-5">
          <div className="flex min-w-0 items-center gap-2">
            <SheetTitle className="truncate text-sm font-medium text-foreground">
              编辑邮箱
            </SheetTitle>
            <Badge
              className="rounded-sm border-border bg-surface-subtle font-mono text-[11px] font-normal text-muted-foreground"
              variant="outline"
            >
              {gameLabel}
            </Badge>
          </div>
          <SheetDescription className="sr-only">
            编辑邮箱前缀、后缀和绑定状态。
          </SheetDescription>
          <Button
            aria-label="关闭编辑"
            className="size-8 shrink-0 text-muted-foreground hover:text-foreground"
            disabled={formBusy}
            size="icon-sm"
            title={formBusy ? "保存中，暂不能关闭" : "关闭编辑"}
            type="button"
            variant="ghost"
            onClick={closeModal}
          >
            <X className="size-4" />
          </Button>
        </div>

        <div className="studio-scrollbar min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
          {emailId ? (
            <EmailForm
              emailId={emailId}
              initialGameKey={initialGameKey}
              presentation="modal"
              onBusyChange={setFormBusy}
            />
          ) : (
            <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              无效的邮箱ID
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
