"use client";

import { ACCOUNT_STATUS } from "@wuliuqi/types";
import type { PublicShopAccount } from "@wuliuqi/types";
import { Button } from "@wuliuqi/ui/components/button";
import { Separator } from "@wuliuqi/ui/components/separator";
import { toast } from "@wuliuqi/ui/components/sonner";
import { cn } from "@wuliuqi/ui/lib/utils";
import {
  Camera,
  Check,
  CheckCircle2,
  Clock3,
  Copy,
  ExternalLink,
  MessageSquareText,
  ShieldCheck,
  Store,
} from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { AccountMedia } from "@/components/account-detail/account-media";
import { ContactOptionsButton } from "@/components/contact-options-button";
import {
  buildAccountInquiryText,
  formatDate,
  formatPrice,
  getAccountHighlights,
  getGameLabel,
  getStatusLabel,
  type HighlightTone,
} from "@/lib/account-display";
import {
  captureAccountContactClicked,
  captureAccountDetailViewedOnce,
  captureAccountXianyuClicked,
} from "@/lib/analytics";
import { copyText } from "@/lib/clipboard";
import { SHOP_CONFIG } from "@/lib/config";
import { recordRecentlyViewed } from "@/lib/recently-viewed";

const HIGHLIGHT_TONE_CLASSES: Record<HighlightTone, string> = {
  mythic: "bg-rose-500/10 text-rose-700 dark:bg-rose-400/15 dark:text-rose-300",
  legendary:
    "bg-amber-500/12 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300",
  default: "bg-secondary text-secondary-foreground",
};

export function AccountDetailClient({
  account,
}: {
  account: PublicShopAccount;
}) {
  const [copiedSerial, setCopiedSerial] = useState(false);
  const [copiedInquiry, setCopiedInquiry] = useState(false);
  const trackedViewRef = useRef<string | null>(null);

  const isListed = account.status === ACCOUNT_STATUS.listed;
  const highlights = getAccountHighlights(account, 4);
  const inquiryText = buildAccountInquiryText(account);

  useEffect(() => {
    recordRecentlyViewed(account);
    trackedViewRef.current = captureAccountDetailViewedOnce(
      account,
      "page",
      trackedViewRef.current,
    );
  }, [account]);

  async function handleCopySerial() {
    const ok = await copyText(account.serialNumber);

    if (ok) {
      setCopiedSerial(true);
      toast.success(`已复制编号：${account.serialNumber}`);
      window.setTimeout(() => setCopiedSerial(false), 1600);
    } else {
      toast.error("复制失败，请手动复制编号");
    }
  }

  async function handleCopyInquiry() {
    const ok = await copyText(inquiryText);

    if (ok) {
      setCopiedInquiry(true);
      toast.success("咨询话术已复制，发送给卖家即可快速核验");
      window.setTimeout(() => setCopiedInquiry(false), 1800);
    } else {
      toast.error("复制失败，请重试");
    }
  }

  return (
    <>
      <div className="grid min-w-0 grid-cols-1 gap-8 pb-20 lg:grid-cols-10 lg:items-start lg:gap-10 lg:pb-0">
        <AccountMedia
          className="min-w-0 lg:col-span-6"
          images={account.images}
          title={account.title}
        />

        <aside className="min-w-0 space-y-7 lg:sticky lg:top-24 lg:col-span-4">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-secondary px-2 py-0.5 text-xs font-medium text-secondary-foreground">
                {getGameLabel(account.gameKey)}
              </span>
              <span
                className={cn(
                  "rounded-md px-2 py-0.5 text-xs font-medium",
                  isListed
                    ? "bg-emerald-500/10 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300"
                    : "bg-secondary text-muted-foreground",
                )}
              >
                {getStatusLabel(account.status)}
              </span>
              <button
                className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                title="一键复制账号编号"
                type="button"
                onClick={() => void handleCopySerial()}
              >
                <span>{account.serialNumber}</span>
                {copiedSerial ? (
                  <Check className="size-3 text-positive" />
                ) : (
                  <Copy className="size-3" />
                )}
              </button>
            </div>

            <h1 className="text-2xl font-medium leading-tight tracking-tight text-foreground sm:text-3xl">
              {account.title}
            </h1>

            <div className="flex items-baseline gap-3">
              <span className="font-mono text-3xl font-semibold tabular-nums text-price">
                {formatPrice(account.price)}
              </span>
              <span className="text-xs text-muted-foreground">
                支持分期 / 预定 · 闲鱼担保交易
              </span>
            </div>

            {highlights.length > 0 ? (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {highlights.map((item) => (
                  <span
                    key={item.label}
                    className={cn(
                      "rounded-md px-2 py-1 text-xs font-medium",
                      HIGHLIGHT_TONE_CLASSES[item.tone],
                    )}
                  >
                    {item.label}
                  </span>
                ))}
              </div>
            ) : null}
          </div>

          <div className="space-y-2.5">
            {account.xianyuUrl ? (
              <Button
                asChild
                className="h-12 w-full rounded-lg text-sm font-medium"
              >
                <a
                  href={account.xianyuUrl}
                  rel="noreferrer"
                  target="_blank"
                  onClick={() => captureAccountXianyuClicked(account, "page")}
                >
                  前往闲鱼购买
                  <ExternalLink className="size-4" />
                </a>
              </Button>
            ) : (
              <Button
                className="h-12 w-full rounded-lg text-sm font-medium"
                disabled
              >
                暂无闲鱼直达链接，请联系卖家
              </Button>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <ContactOptionsButton
                className="h-11"
                inquiryText={inquiryText}
                variant="outline"
                onContactClick={(method) =>
                  captureAccountContactClicked(account, "page", method)
                }
              />
              <Button
                className="h-11 w-full rounded-lg text-sm font-medium"
                type="button"
                variant="outline"
                onClick={() => void handleCopyInquiry()}
              >
                {copiedInquiry ? (
                  <Check className="size-4 text-positive" />
                ) : (
                  <MessageSquareText className="size-4" />
                )}
                {copiedInquiry ? "已复制话术" : "复制咨询话术"}
              </Button>
            </div>
          </div>

          {account.attributeValues.length > 0 ? (
            <section className="space-y-3">
              <h2 className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                账号属性
              </h2>
              <div className="grid grid-cols-2 gap-2">
                {account.attributeValues.map((attribute) => (
                  <div
                    key={attribute.key}
                    className="rounded-lg bg-muted/60 px-3.5 py-2.5"
                  >
                    <div className="truncate text-xs text-muted-foreground">
                      {attribute.label}
                      {!attribute.enabled ? "（已停用）" : ""}
                    </div>
                    <div className="mt-1 truncate text-sm font-medium text-foreground">
                      {attribute.displayValue}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          <Separator />

          <section className="space-y-3">
            <h2 className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              账号说明
            </h2>
            <div
              className="rounded-xl bg-muted/50 p-4 text-sm leading-7 text-foreground/90 break-words"
              dangerouslySetInnerHTML={{ __html: account.description || "-" }}
            />
          </section>

          <div className="grid grid-cols-2 gap-2.5">
            <MetaTile
              icon={<Camera className="size-3.5" />}
              label="实拍截图"
              value={`${account.images.length} 张`}
            />
            <MetaTile
              icon={<Store className="size-3.5" />}
              label="官方店铺"
              value={SHOP_CONFIG.siteName}
            />
            <MetaTile
              icon={<Clock3 className="size-3.5" />}
              label="最近更新"
              value={formatDate(account.updatedAt)}
            />
            <MetaTile
              icon={<ShieldCheck className="size-3.5" />}
              label="交易方式"
              value="闲鱼担保"
            />
          </div>

          <section className="space-y-2.5 rounded-xl border border-border/80 bg-muted/35 p-4 text-xs leading-6 text-muted-foreground">
            <div className="text-sm font-medium text-foreground">交易提醒</div>
            <NoticeRow>
              点击链接跳入闲鱼联系，认准店铺：{SHOP_CONFIG.siteName}
              ；微信咨询认准：
              <span className="font-mono text-foreground">
                {SHOP_CONFIG.wechatId}
              </span>
              。
            </NoticeRow>
            <NoticeRow>
              付款前请核验账号编号、标价与实拍截图，支持分期与预定服务。
            </NoticeRow>
            <NoticeRow>
              未成年人不得参与虚拟物品交易；数字商品售出后不支持七天无理由退货。
            </NoticeRow>
          </section>
        </aside>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 px-4 py-2.5 backdrop-blur-md lg:hidden">
        <div
          className={cn(
            "mx-auto grid max-w-2xl items-center gap-2 pb-[env(safe-area-inset-bottom)]",
            account.xianyuUrl
              ? "grid-cols-[auto_minmax(0,1fr)_minmax(0,1fr)]"
              : "grid-cols-[auto_1fr]",
          )}
        >
          <div className="min-w-20 pr-1">
            <div className="text-[11px] text-muted-foreground">售价</div>
            <div className="truncate font-mono text-lg font-semibold tabular-nums text-price">
              {formatPrice(account.price)}
            </div>
          </div>
          <ContactOptionsButton
            className="h-11 min-w-0 px-2"
            inquiryText={inquiryText}
            variant={account.xianyuUrl ? "outline" : "full"}
            onContactClick={(method) =>
              captureAccountContactClicked(account, "page", method)
            }
          />
          {account.xianyuUrl ? (
            <Button
              asChild
              className="h-11 w-full gap-1 rounded-lg px-1 text-sm font-medium"
            >
              <a
                href={account.xianyuUrl}
                rel="noreferrer"
                target="_blank"
                onClick={() => captureAccountXianyuClicked(account, "page")}
              >
                闲鱼购买
                <ExternalLink className="size-4" />
              </a>
            </Button>
          ) : null}
        </div>
      </div>
    </>
  );
}

function MetaTile({
  icon,
  label,
  value,
}: {
  icon: ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-lg border border-border/70 px-3 py-2.5">
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
        {icon}
        <span>{label}</span>
      </div>
      <div className="mt-1 truncate text-sm font-medium text-foreground">
        {value}
      </div>
    </div>
  );
}

function NoticeRow({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-start gap-2">
      <CheckCircle2 className="mt-1 size-3.5 shrink-0 text-positive" />
      <span>{children}</span>
    </div>
  );
}
