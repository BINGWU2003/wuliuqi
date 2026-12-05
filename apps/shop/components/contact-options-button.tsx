"use client";

import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@wuliuqi/ui/components/sheet";
import { toast } from "@wuliuqi/ui/components/sonner";
import { cn } from "@wuliuqi/ui/lib/utils";
import {
  Check,
  Copy,
  ExternalLink,
  MessageCircle,
  MessagesSquare,
  X,
} from "lucide-react";
import type { ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import { ScrapsButton } from "@/components/scraps-primitives";
import type { AccountContactMethod } from "@/lib/analytics";
import { copyTextToClipboard } from "@/lib/clipboard";
import { SHOP_WECHAT_ID, SHOP_XIANYU_URL } from "@/lib/contact";

type ContactButtonVariant = "full" | "floating" | "sidebar";

export function ContactOptionsButton({
  avoidBottomTabs = false,
  className,
  collapsed = false,
  onContactClick,
  variant = "full",
}: {
  avoidBottomTabs?: boolean;
  className?: string;
  collapsed?: boolean;
  onContactClick?: (method: AccountContactMethod) => void;
  variant?: ContactButtonVariant;
}) {
  const [open, setOpen] = useState(false);
  const [copiedOnly, setCopiedOnly] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  async function copyWechatOnly() {
    onContactClick?.("wechat");
    const copied = await copyTextToClipboard(SHOP_WECHAT_ID);

    if (copied) {
      setCopiedOnly(true);
      toast.success(`已复制微信号：${SHOP_WECHAT_ID}`);
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      timerRef.current = window.setTimeout(() => setCopiedOnly(false), 1800);
    } else {
      toast.error("复制失败，请手动复制页面上的微信号");
    }
  }

  async function openWechat() {
    onContactClick?.("wechat");
    const copied = await copyTextToClipboard(SHOP_WECHAT_ID);

    setOpen(false);

    if (copied) {
      toast.success("微信号已复制，打开微信后可直接粘贴搜索");
    } else {
      toast.warning("正在打开微信，可手动复制页面上的微信号");
    }

    window.location.href = "weixin://";
  }

  function openXianyu() {
    onContactClick?.("xianyu");
    setOpen(false);
    window.open(SHOP_XIANYU_URL, "_blank", "noopener,noreferrer");
  }

  return (
    <>
      {variant === "floating" ? (
        <ScrapsButton
          aria-label="联系卖家"
          className={cn(
            "fixed right-3 z-40 h-10 px-3.5 shadow-[0_3px_0_0_var(--chonk-primary),0_8px_20px_rgba(16,8,40,0.22)] md:hidden",
            avoidBottomTabs
              ? "bottom-[calc(3.75rem+env(safe-area-inset-bottom)+0.75rem)]"
              : "bottom-[calc(env(safe-area-inset-bottom)+1rem)]",
            className,
          )}
          size="md"
          title="联系卖家"
          variant="primary"
          onClick={() => setOpen(true)}
        >
          <MessagesSquare size={16} />
          <span>联系卖家</span>
        </ScrapsButton>
      ) : variant === "sidebar" ? (
        <ScrapsButton
          aria-label="联系卖家"
          className={cn(
            collapsed ? "size-9 px-0" : "h-9 w-full justify-center",
            className,
          )}
          size={collapsed ? "icon" : "md"}
          title="联系卖家"
          variant="primary"
          onClick={() => setOpen(true)}
        >
          <MessagesSquare size={16} />
          {collapsed ? null : <span>联系卖家</span>}
        </ScrapsButton>
      ) : (
        <ScrapsButton
          aria-label="联系卖家"
          className={cn("h-10 w-full", className)}
          size="lg"
          title="联系卖家"
          variant="secondary"
          onClick={() => setOpen(true)}
        >
          <MessagesSquare size={16} />
          <span>联系卖家</span>
        </ScrapsButton>
      )}

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          className="left-1/2 max-h-[calc(100vh-2rem)] w-full max-w-md -translate-x-1/2 rounded-t-lg border-border-strong bg-surface p-0 shadow-[var(--shadow-high)]"
          side="bottom"
        >
          <SheetHeader className="flex-row items-start justify-between gap-3 border-b border-border px-4 py-3.5 text-left">
            <div className="min-w-0">
              <SheetTitle className="text-base font-semibold text-foreground">
                联系卖家 · 567手游店
              </SheetTitle>
              <SheetDescription className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                <span>官方微信号</span>
                <code className="rounded-[4px] border border-border bg-secondary px-1.5 py-0.5 font-mono text-xs font-medium text-foreground">
                  {SHOP_WECHAT_ID}
                </code>
              </SheetDescription>
            </div>
            <ScrapsButton
              aria-label="关闭联系方式"
              size="icon-sm"
              variant="ghost"
              onClick={() => setOpen(false)}
            >
              <X size={16} />
            </ScrapsButton>
          </SheetHeader>

          <div className="space-y-2.5 p-4 pb-[calc(env(safe-area-inset-bottom)+1rem)]">
            <ContactOption
              accent="success"
              description={`仅复制微信号 ${SHOP_WECHAT_ID}，不自动跳转`}
              icon={copiedOnly ? <Check size={17} /> : <Copy size={17} />}
              title={copiedOnly ? "已复制微信号" : "仅复制微信号"}
              onClick={() => void copyWechatOnly()}
            />
            <ContactOption
              accent="primary"
              description="复制微信号并直接拉起微信 App"
              icon={<MessageCircle size={17} />}
              title="复制并打开微信"
              onClick={() => void openWechat()}
            />
            <ContactOption
              accent="neutral"
              description="通过闲鱼担保交易店铺沟通下单"
              icon={<ExternalLink size={17} />}
              title="前往闲鱼店铺"
              onClick={openXianyu}
            />
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}

function ContactOption({
  accent,
  description,
  icon,
  onClick,
  title,
}: {
  accent: "primary" | "success" | "neutral";
  description: string;
  icon: ReactNode;
  onClick: () => void;
  title: string;
}) {
  const iconBadgeClass = {
    primary: "border-info-border bg-info-muted text-accent-content",
    success: "border-success-border bg-success-muted text-success-content",
    neutral: "border-border-strong bg-secondary text-foreground",
  }[accent];

  return (
    <button
      className="scraps-chonk-secondary flex w-full cursor-pointer items-center gap-3 rounded-md p-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
      type="button"
      onClick={onClick}
    >
      <span
        className={cn(
          "grid size-9 shrink-0 place-items-center rounded-md border",
          iconBadgeClass,
        )}
      >
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-foreground">
          {title}
        </span>
        <span className="mt-0.5 block text-xs leading-5 text-muted-foreground">
          {description}
        </span>
      </span>
    </button>
  );
}
