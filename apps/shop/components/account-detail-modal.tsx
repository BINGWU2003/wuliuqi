"use client";

import { DEFAULT_GAME_KEY, GAME_KEY } from "@wuliuqi/types";
import type { GameKey, ShopAccount } from "@wuliuqi/types";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@wuliuqi/ui/components/sheet";
import { ExternalLink, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { AccountDetail } from "@/components/account-detail";
import {
  CopySerialButton,
  ScrapsBadge,
  ScrapsButton,
  scrapsButtonClassName,
  ScrapsHotkey,
} from "@/components/scraps-primitives";

function hasNestedOverlayOpen() {
  if (typeof document === "undefined") {
    return false;
  }

  return Boolean(
    document.querySelector('[data-image-lightbox="true"]') ||
      document.querySelectorAll('[role="dialog"]').length > 1,
  );
}

export function AccountDetailModal({
  gameKey = DEFAULT_GAME_KEY,
  id,
}: {
  gameKey?: GameKey;
  id: number | null;
}) {
  const router = useRouter();
  const [loadedAccount, setLoadedAccount] = useState<ShopAccount | null>(null);

  const closeModal = useCallback(() => {
    router.back();
  }, [router]);

  const gameLabel = gameKey === GAME_KEY.sanguosha ? "三国杀" : "CODM";
  const gameTone = gameKey === GAME_KEY.sanguosha ? "sanguosha" : "codm";
  const standaloneHref =
    id !== null
      ? `${gameKey === GAME_KEY.sanguosha ? "/sanguosha-account-info" : "/codm-account-info"}?id=${id}`
      : null;

  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) {
          if (hasNestedOverlayOpen()) {
            return;
          }
          closeModal();
        }
      }}
    >
      <SheetContent
        className="scraps-slide-over-panel inset-y-0 right-0 flex h-[100dvh] w-screen max-w-none flex-col gap-0 overflow-hidden border-l border-border-strong bg-background p-0 shadow-[var(--shadow-high)] sm:w-[min(92vw,960px)] sm:max-w-[960px]"
        side="right"
        onEscapeKeyDown={(event) => {
          if (hasNestedOverlayOpen()) {
            event.preventDefault();
          }
        }}
        onInteractOutside={(event) => {
          if (hasNestedOverlayOpen()) {
            event.preventDefault();
          }
        }}
        onPointerDownOutside={(event) => {
          if (hasNestedOverlayOpen()) {
            event.preventDefault();
          }
        }}
      >
        <SheetTitle className="sr-only">
          {loadedAccount
            ? `${gameLabel} 账号详情：${loadedAccount.serialNumber}`
            : `${gameLabel} 账号详情`}
        </SheetTitle>
        <SheetDescription className="sr-only">
          查看账号实拍截图、属性配置、售价与闲鱼购买方式。
        </SheetDescription>

        {/* Sentry Slide-Over Top Context Bar */}
        <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-border bg-surface/95 px-3 backdrop-blur sm:px-4">
          <div className="flex min-w-0 items-center gap-2">
            <ScrapsBadge tone={gameTone}>{gameLabel}</ScrapsBadge>
            {loadedAccount ? (
              <CopySerialButton serialNumber={loadedAccount.serialNumber} />
            ) : id !== null ? (
              <span className="font-mono text-xs text-muted-foreground tabular-nums">
                #{id}
              </span>
            ) : null}
            <span className="hidden truncate text-xs text-muted-foreground sm:inline">
              {loadedAccount?.title ?? "账号详情抽屉"}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {standaloneHref ? (
              <a
                className={scrapsButtonClassName({
                  size: "xs",
                  variant: "secondary",
                })}
                href={standaloneHref}
                title="在新页面打开完整账号详情"
              >
                <ExternalLink size={12} />
                <span className="hidden sm:inline">完整页打开</span>
              </a>
            ) : null}
            <ScrapsHotkey className="hidden sm:inline-flex">Esc</ScrapsHotkey>
            <ScrapsButton
              aria-label="关闭详情抽屉"
              size="icon-sm"
              title="关闭详情 (Esc)"
              variant="ghost"
              onClick={closeModal}
            >
              <X size={16} />
            </ScrapsButton>
          </div>
        </div>

        {/* Scrollable Drawer Body */}
        <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-5">
          <AccountDetail
            gameKey={gameKey}
            id={id}
            presentation="modal"
            onAccountLoaded={setLoadedAccount}
          />
        </div>
      </SheetContent>
    </Sheet>
  );
}
