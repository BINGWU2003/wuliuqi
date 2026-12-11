"use client";

import { Button } from "@wuliuqi/ui/components/button";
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
  Copy,
  ExternalLink,
  MessageCircle,
  MessagesSquare,
  X,
} from "lucide-react";
import type { ReactNode } from "react";
import { useState } from "react";
import type { AccountContactMethod } from "@/lib/analytics";
import { copyText } from "@/lib/clipboard";
import { SHOP_WECHAT_ID, SHOP_XIANYU_URL } from "@/lib/contact";

type ContactButtonVariant = "full" | "nav" | "outline" | "inline";

export function ContactOptionsButton({
  className,
  inquiryText,
  label = "联系卖家",
  onContactClick,
  variant = "full",
}: {
  className?: string;
  inquiryText?: string;
  label?: string;
  onContactClick?: (method: AccountContactMethod) => void;
  variant?: ContactButtonVariant;
}) {
  const [open, setOpen] = useState(false);

  async function openWechat() {
    onContactClick?.("wechat");
    const copied = await copyText(SHOP_WECHAT_ID);

    setOpen(false);

    if (copied) {
      toast.success("微信号已复制，打开微信即可粘贴搜索");
    } else {
      toast.warning(`微信号：${SHOP_WECHAT_ID}，请手动复制添加`);
    }

    window.location.href = "weixin://";
  }

  async function copyWechatOnly() {
    onContactClick?.("wechat");
    const copied = await copyText(SHOP_WECHAT_ID);

    if (copied) {
      toast.success(`已复制微信号：${SHOP_WECHAT_ID}`);
      setOpen(false);
    } else {
      toast.error("复制失败，请手动长按复制");
    }
  }

  function openXianyu() {
    onContactClick?.("xianyu");
    setOpen(false);
    window.open(SHOP_XIANYU_URL, "_blank", "noopener,noreferrer");
  }

  async function copyInquiry() {
    if (!inquiryText) {
      return;
    }

    const copied = await copyText(inquiryText);

    if (copied) {
      toast.success("咨询话术已复制，发送给卖家即可快速核验");
    } else {
      toast.error("复制失败，请重试");
    }
  }

  return (
    <>
      {variant === "nav" ? (
        <button
          aria-label={label}
          className={cn(
            "inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium text-foreground/80 transition-colors hover:bg-accent hover:text-foreground",
            className,
          )}
          type="button"
          onClick={() => setOpen(true)}
        >
          <MessagesSquare className="size-4" />
          <span className="hidden md:inline">{label}</span>
        </button>
      ) : variant === "inline" ? (
        <button
          className={cn(
            "text-sm text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline",
            className,
          )}
          type="button"
          onClick={() => setOpen(true)}
        >
          {label}
        </button>
      ) : (
        <Button
          aria-label={label}
          className={cn(
            "h-12 w-full rounded-lg text-sm font-medium",
            className,
          )}
          type="button"
          variant={variant === "outline" ? "outline" : "default"}
          onClick={() => setOpen(true)}
        >
          <MessagesSquare className="size-4" />
          {label}
        </Button>
      )}

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          className="inset-x-0 bottom-0 left-1/2 top-auto max-h-[85dvh] w-full max-w-md -translate-x-1/2 rounded-t-xl border-x border-t p-0"
          side="bottom"
        >
          <SheetHeader className="flex flex-row items-center justify-between border-b border-border px-5 py-4 text-left">
            <div>
              <SheetTitle className="text-base font-medium">
                联系五六七手游店
              </SheetTitle>
              <SheetDescription className="mt-0.5 text-xs">
                微信号：{SHOP_WECHAT_ID} · 支持闲鱼担保交易
              </SheetDescription>
            </div>
            <button
              aria-label="关闭联系方式"
              className="flex size-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              type="button"
              onClick={() => setOpen(false)}
            >
              <X className="size-4" />
            </button>
          </SheetHeader>

          <div className="space-y-2.5 p-5 pb-[calc(env(safe-area-inset-bottom)+1.25rem)]">
            <ContactOption
              description={`复制微信号 ${SHOP_WECHAT_ID} 并尝试打开微信`}
              icon={<MessageCircle className="size-4" />}
              title="微信联系"
              onClick={() => void openWechat()}
            />
            <ContactOption
              description="仅复制微信号到剪贴板"
              icon={<Copy className="size-4" />}
              title="复制微信号"
              onClick={() => void copyWechatOnly()}
            />
            <ContactOption
              description="前往闲鱼店铺沟通，支持平台担保交易"
              icon={<ExternalLink className="size-4" />}
              title="闲鱼店铺联系"
              onClick={openXianyu}
            />
            {inquiryText ? (
              <ContactOption
                description="复制当前账号编号、标题与价格，发给卖家快速确认"
                icon={<Copy className="size-4" />}
                title="复制咨询话术"
                onClick={() => void copyInquiry()}
              />
            ) : null}
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}

function ContactOption({
  description,
  icon,
  onClick,
  title,
}: {
  description: string;
  icon: ReactNode;
  onClick: () => void;
  title: string;
}) {
  return (
    <button
      className="flex w-full items-center gap-3.5 rounded-lg border border-border bg-card p-3.5 text-left transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      type="button"
      onClick={onClick}
    >
      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-foreground">
          {title}
        </span>
        <span className="mt-0.5 block text-xs text-muted-foreground">
          {description}
        </span>
      </span>
    </button>
  );
}
