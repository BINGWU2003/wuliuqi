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
  ShieldCheck,
} from "lucide-react";
import type { ReactNode } from "react";
import { useState } from "react";
import type { AccountContactMethod } from "@/lib/analytics";
import { copyText } from "@/lib/clipboard";
import { SHOP_WECHAT_ID, SHOP_XIANYU_URL } from "@/lib/contact";

type ContactButtonVariant = "full" | "header" | "outline";

export function ContactOptionsButton({
  className,
  label = "联系卖家",
  onContactClick,
  variant = "full",
}: {
  className?: string;
  label?: string;
  onContactClick?: (method: AccountContactMethod) => void;
  variant?: ContactButtonVariant;
}) {
  const [open, setOpen] = useState(false);
  const isHeader = variant === "header";
  const isOutline = variant === "outline";

  async function openWechat() {
    onContactClick?.("wechat");
    const copied = await copyText(SHOP_WECHAT_ID);

    setOpen(false);

    if (copied) {
      toast.success("微信号已复制，打开微信后可直接粘贴搜索");
    } else {
      toast.warning("正在打开微信，可手动复制页面上的微信号");
    }

    window.location.href = "weixin://";
  }

  async function copyWechatOnly() {
    const copied = await copyText(SHOP_WECHAT_ID);

    if (copied) {
      toast.success(`已复制微信号：${SHOP_WECHAT_ID}`);
    } else {
      toast.error("复制失败，请手动长按复制");
    }
  }

  function openXianyu() {
    onContactClick?.("xianyu");
    setOpen(false);
    window.open(SHOP_XIANYU_URL, "_blank", "noopener,noreferrer");
  }

  return (
    <>
      <Button
        aria-label={label}
        className={cn(
          isHeader
            ? "h-9 rounded-lg bg-primary px-3.5 text-xs font-extrabold text-primary-foreground shadow-sm shadow-primary/20 hover:bg-primary/90 dark:bg-primary dark:text-primary-foreground dark:hover:bg-primary/90"
            : isOutline
              ? "h-11 w-full rounded-lg border-border bg-secondary/80 font-bold text-foreground hover:border-primary/60 hover:bg-accent"
              : "h-11 w-full rounded-lg bg-primary font-extrabold text-primary-foreground shadow-sm shadow-primary/20 hover:bg-primary/90 dark:bg-primary dark:text-primary-foreground dark:hover:bg-primary/90",
          className,
        )}
        title={label}
        type="button"
        variant={isOutline ? "outline" : "default"}
        onClick={() => setOpen(true)}
      >
        <MessagesSquare size={isHeader ? 15 : 17} />
        <span>{label}</span>
      </Button>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          className="left-1/2 max-h-[calc(100vh-2rem)] w-full max-w-md -translate-x-1/2 rounded-t-2xl border-border bg-card p-0"
          side="bottom"
        >
          <SheetHeader className="border-b border-border px-5 py-4 text-left">
            <div className="flex items-center justify-between gap-2 pr-8">
              <SheetTitle className="text-base font-extrabold">
                联系官方客服
              </SheetTitle>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-2 py-0.5 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                <ShieldCheck size={12} />
                567手游店
              </span>
            </div>
            <SheetDescription className="flex items-center justify-between gap-2 pt-1 text-xs">
              <span>官方微信号：{SHOP_WECHAT_ID}</span>
              <button
                className="inline-flex items-center gap-1 rounded-md border border-border bg-muted px-2 py-0.5 text-[11px] font-bold text-foreground transition-colors hover:border-primary/60"
                type="button"
                onClick={copyWechatOnly}
              >
                <Copy size={11} />
                仅复制
              </button>
            </SheetDescription>
          </SheetHeader>

          <div className="space-y-3 p-5 pb-[calc(env(safe-area-inset-bottom)+1.25rem)]">
            <ContactOption
              accentClassName="bg-primary text-primary-foreground"
              description="跳转闲鱼「567手游店」，平台担保交易更安心"
              icon={<ExternalLink size={19} />}
              tag="担保推荐"
              title="闲鱼店铺沟通"
              onClick={openXianyu}
            />
            <ContactOption
              accentClassName="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
              description="自动复制微信号并拉起微信，售前答疑 / 分期 / 预定"
              icon={<MessageCircle size={19} />}
              title="微信直接联系"
              onClick={openWechat}
            />
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}

function ContactOption({
  accentClassName,
  description,
  icon,
  onClick,
  tag,
  title,
}: {
  accentClassName: string;
  description: string;
  icon: ReactNode;
  onClick: () => void;
  tag?: string;
  title: string;
}) {
  return (
    <button
      className="flex w-full items-center gap-3.5 rounded-xl border border-border bg-background/80 p-4 text-left transition-all hover:border-primary/60 hover:bg-accent/70 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      type="button"
      onClick={onClick}
    >
      <span
        className={cn(
          "grid size-11 shrink-0 place-items-center rounded-xl",
          accentClassName,
        )}
      >
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2 text-sm font-extrabold text-foreground">
          <span>{title}</span>
          {tag ? (
            <span className="rounded bg-primary/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:text-primary">
              {tag}
            </span>
          ) : null}
        </span>
        <span className="mt-0.5 block text-xs leading-5 text-muted-foreground">
          {description}
        </span>
      </span>
    </button>
  );
}
