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
import { CodmAccountForm, SanguoshaAccountForm } from "@/components/account-form";

export function AccountEditModal({
  accountId,
  initialGameKey = DEFAULT_GAME_KEY,
  mode = "edit",
}: {
  accountId?: number | null;
  initialGameKey?: GameKey;
  mode?: "edit" | "view";
}) {
  const router = useRouter();
  const [formBusy, setFormBusy] = useState(false);
  const isInvalidAccountId = accountId === null;
  const title =
    mode === "view" ? "查看账号" : accountId === undefined ? "新建账号" : "编辑账号";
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
        className="flex h-[100dvh] w-full max-w-none flex-col gap-0 border-l border-border bg-background p-0 sm:max-w-3xl"
        side="right"
        onFocusOutside={preventOutsideDismiss}
        onInteractOutside={preventOutsideDismiss}
        onPointerDownOutside={preventOutsideDismiss}
      >
        <div className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-border bg-sidebar px-4 sm:px-5">
          <div className="flex min-w-0 items-center gap-2">
            <SheetTitle className="truncate text-sm font-medium text-foreground">
              {title}
            </SheetTitle>
            <Badge
              className="rounded-sm border-border bg-surface-subtle font-mono text-[11px] font-normal text-muted-foreground"
              variant="outline"
            >
              {gameLabel}
            </Badge>
          </div>
          <SheetDescription className="sr-only">
            {accountId === undefined
              ? "新建账号图片、价格、状态、邮箱和描述。"
              : mode === "view"
                ? "查看账号图片、价格、状态、邮箱和描述。"
                : "编辑账号图片、价格、状态、邮箱和描述。"}
          </SheetDescription>
          <Button
            aria-label={`关闭${title}`}
            className="size-8 shrink-0 text-muted-foreground hover:text-foreground"
            disabled={formBusy}
            size="icon-sm"
            title={formBusy ? "保存中，暂不能关闭" : `关闭${title}`}
            type="button"
            variant="ghost"
            onClick={closeModal}
          >
            <X className="size-4" />
          </Button>
        </div>

        <div className="studio-scrollbar min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
          {isInvalidAccountId ? (
            <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              无效的账号ID
            </div>
          ) : initialGameKey === GAME_KEY.sanguosha ? (
            <SanguoshaAccountForm
              accountId={accountId}
              mode={mode}
              presentation="modal"
              onBusyChange={setFormBusy}
            />
          ) : (
            <CodmAccountForm
              accountId={accountId}
              mode={mode}
              presentation="modal"
              onBusyChange={setFormBusy}
            />
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
