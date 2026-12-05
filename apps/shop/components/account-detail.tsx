"use client";

import { ACCOUNT_STATUS, DEFAULT_GAME_KEY, GAME_KEY } from "@wuliuqi/types";
import type { GameKey, ShopAccount } from "@wuliuqi/types";
import { ImageLightbox } from "@wuliuqi/ui/components/image-lightbox";
import { Separator } from "@wuliuqi/ui/components/separator";
import { Skeleton } from "@wuliuqi/ui/components/skeleton";
import { toast } from "@wuliuqi/ui/components/sonner";
import { Spinner } from "@wuliuqi/ui/components/spinner";
import { cn } from "@wuliuqi/ui/lib/utils";
import { downloadImageWithWatermark } from "@wuliuqi/utils/browser/image-download";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Expand,
  ExternalLink,
  RefreshCw,
  ShieldCheck,
  Store,
} from "lucide-react";
import Image from "next/image";
import type { ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import { ContactOptionsButton } from "@/components/contact-options-button";
import {
  CopySerialButton,
  ScrapsBadge,
  ScrapsButton,
  scrapsButtonClassName,
  ScrapsCallout,
  type ScrapsBadgeTone,
} from "@/components/scraps-primitives";
import {
  formatDate,
  formatPrice,
  getAccountBadges,
  getStatusLabel,
} from "@/lib/account-display";
import {
  captureAccountContactClicked,
  captureAccountDetailViewedOnce,
  captureAccountXianyuClicked,
  type AccountDetailPresentation,
} from "@/lib/analytics";
import { fetchAccount } from "@/lib/client-api";
import { SHOP_WECHAT_ID } from "@/lib/contact";

function getStatusTone(status: ShopAccount["status"]): ScrapsBadgeTone {
  if (status === ACCOUNT_STATUS.listed) {
    return "success";
  }

  if (status === ACCOUNT_STATUS.sold) {
    return "danger";
  }

  return "warning";
}

export function AccountDetail({
  gameKey = DEFAULT_GAME_KEY,
  id,
  onAccountLoaded,
  presentation = "page",
}: {
  gameKey?: GameKey;
  id: number | null;
  onAccountLoaded?: (account: ShopAccount) => void;
  presentation?: AccountDetailPresentation;
}) {
  const [account, setAccount] = useState<ShopAccount | null>(null);
  const [loading, setLoading] = useState(Boolean(id));
  const [error, setError] = useState(id ? "" : "无效的账号ID");
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [retryToken, setRetryToken] = useState(0);
  const trackedViewRef = useRef<string | null>(null);
  const onAccountLoadedRef = useRef(onAccountLoaded);

  useEffect(() => {
    onAccountLoadedRef.current = onAccountLoaded;
  }, [onAccountLoaded]);

  useEffect(() => {
    if (!id) {
      setAccount(null);
      setLoading(false);
      setError("无效的账号ID");
      return;
    }

    const controller = new AbortController();
    let active = true;

    setAccount(null);
    setLoading(true);
    setError("");

    fetchAccount(id, gameKey, { signal: controller.signal })
      .then((nextAccount) => {
        if (!active) {
          return;
        }

        setAccount(nextAccount);
        setSelectedImageIndex(0);
        onAccountLoadedRef.current?.(nextAccount);
      })
      .catch((fetchError) => {
        if (!active || controller.signal.aborted || isAbortError(fetchError)) {
          return;
        }

        const message =
          fetchError instanceof Error ? fetchError.message : "获取账号信息失败";
        setError(message);
        toast.error(message);
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [gameKey, id, retryToken]);

  useEffect(() => {
    if (!account) {
      return;
    }

    trackedViewRef.current = captureAccountDetailViewedOnce(
      account,
      presentation,
      trackedViewRef.current,
    );
  }, [account, presentation]);

  if (loading) {
    return <DetailSkeleton presentation={presentation} />;
  }

  if (error) {
    return (
      <div className="mx-auto max-w-2xl">
        <ScrapsCallout title="获取账号详情失败" tone="danger">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="text-sm font-semibold text-danger-content">
                {error}
              </div>
              {id ? (
                <div className="mt-0.5 text-xs text-muted-foreground">
                  可以点击右侧按钮重新拉取账号详情。
                </div>
              ) : null}
            </div>
            {id ? (
              <ScrapsButton
                size="sm"
                title="重新加载账号详情"
                variant="secondary"
                onClick={() => setRetryToken((current) => current + 1)}
              >
                {loading ? <Spinner /> : <RefreshCw size={14} />}
                重新加载
              </ScrapsButton>
            ) : null}
          </div>
        </ScrapsCallout>
      </div>
    );
  }

  if (!account) {
    return (
      <div className="scraps-panel mx-auto max-w-2xl rounded-md p-8 text-center text-sm text-muted-foreground">
        账号不存在或已下架
      </div>
    );
  }

  const badges = getAccountBadges(account);
  const isModal = presentation === "modal";
  const Root = isModal ? "div" : "main";
  const safeSelectedImageIndex = account.images[selectedImageIndex]
    ? selectedImageIndex
    : 0;
  const gameLabel =
    account.gameKey === GAME_KEY.sanguosha ? "三国杀" : "CODM";
  const gameTone: ScrapsBadgeTone =
    account.gameKey === GAME_KEY.sanguosha ? "sanguosha" : "codm";

  return (
    <Root
      className={cn(
        "mx-auto grid w-full gap-4",
        isModal
          ? "grid-cols-1 xl:grid-cols-[minmax(0,1.25fr)_minmax(310px,0.75fr)]"
          : "grid-cols-1 lg:grid-cols-[minmax(0,1.4fr)_minmax(340px,0.6fr)]",
      )}
    >
      {/* Compact Summary shown above gallery when single-column */}
      <CompactAccountSummary
        account={account}
        badges={badges}
        gameLabel={gameLabel}
        gameTone={gameTone}
        isModal={isModal}
      />

      {/* Left Main Content: Gallery + Description + Notice */}
      <section
        className={cn(
          "min-w-0 space-y-4",
          isModal ? "pb-20 xl:pb-0" : "pb-6 lg:pb-0",
        )}
      >
        <AccountGallery
          account={account}
          selectedIndex={safeSelectedImageIndex}
          onPreview={() => setPreviewOpen(true)}
          onSelect={setSelectedImageIndex}
        />

        {/* Account Description */}
        <div className="scraps-panel overflow-hidden rounded-md">
          <div className="flex items-center justify-between border-b border-border bg-secondary/40 px-4 py-2.5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              账号说明
            </h2>
            <span className="font-mono text-[11px] text-muted-foreground">
              DETAILS
            </span>
          </div>
          <div className="p-4">
            <div
              className="min-h-16 rounded-[5px] border border-border bg-background/70 p-3.5 text-sm leading-7 text-foreground/90 break-words"
              dangerouslySetInnerHTML={{ __html: account.description || "-" }}
            />
          </div>
        </div>

        {/* Transaction Warning Callout */}
        <ScrapsCallout
          icon={<AlertTriangle size={13} />}
          title="交易提醒"
          tone="warning"
        >
          <ul className="list-disc space-y-1 pl-4 text-xs leading-6 sm:text-sm">
            <li>
              购买可点击链接跳入闲鱼 App 联系，认准店铺：
              <strong className="font-semibold text-foreground">
                567手游店
              </strong>
              ；私下购买认准官方微信号：
              <code className="mx-1 rounded-[4px] border border-border bg-surface px-1.5 py-0.5 font-mono text-xs text-foreground">
                {SHOP_WECHAT_ID}
              </code>
              。
            </li>
            <li>购买账号支持分期、预定服务等，详询客服。</li>
            <li>国家法律规定，未成年人不能参与虚拟物品交易。</li>
            <li>数字化商品根据商品性质不支持七天无理由退货及三包服务。</li>
          </ul>
        </ScrapsCallout>
      </section>

      {/* Right Sticky Action Rail (Desktop / Wide Drawer) */}
      <aside
        className={cn(
          "hidden space-y-3 self-start",
          isModal
            ? "xl:sticky xl:top-0 xl:block"
            : "lg:sticky lg:top-16 lg:block",
        )}
      >
        <div className="scraps-panel overflow-hidden rounded-md">
          <div className="space-y-3 border-b border-border p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <ScrapsBadge tone={gameTone}>{gameLabel}</ScrapsBadge>
                <CopySerialButton serialNumber={account.serialNumber} />
              </div>
              <ScrapsBadge tone={getStatusTone(account.status)}>
                {getStatusLabel(account.status)}
              </ScrapsBadge>
            </div>

            <h1 className="text-lg font-bold leading-snug text-foreground">
              {account.title}
            </h1>

            {badges.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {badges.map((badge) => (
                  <ScrapsBadge key={badge} tone="neutral">
                    {badge}
                  </ScrapsBadge>
                ))}
              </div>
            ) : null}
          </div>

          <div className="space-y-4 p-4">
            {/* Price Block */}
            <div className="rounded-md border border-border bg-background/70 px-3.5 py-3">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                当前售价
              </div>
              <div className="mt-1 font-mono text-3xl font-bold leading-none tracking-tight text-price tabular-nums">
                {formatPrice(account.price)}
              </div>
            </div>

            {/* Structured Attributes */}
            {account.attributeValues.length > 0 ? (
              <div className="space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  账号属性
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {account.attributeValues.map((attribute) => (
                    <div
                      className="rounded-[5px] border border-border bg-background/70 px-2.5 py-2"
                      key={attribute.key}
                    >
                      <div className="truncate text-[11px] font-medium text-muted-foreground">
                        {attribute.label}
                        {!attribute.enabled ? "（已停用）" : ""}
                      </div>
                      <div className="mt-0.5 truncate font-mono text-sm font-semibold text-foreground tabular-nums">
                        {attribute.displayValue}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {/* Primary & Secondary Action Buttons */}
            <div className="grid grid-cols-2 gap-2">
              <ContactOptionsButton
                className="h-10"
                onContactClick={(method) =>
                  captureAccountContactClicked(account, presentation, method)
                }
              />
              <XianyuPurchaseButton
                account={account}
                label="闲鱼购买"
                presentation={presentation}
              />
            </div>

            <Separator />

            {/* Compact Telemetry / Metadata Grid */}
            <div className="grid grid-cols-2 gap-2">
              <Metric
                icon={<Camera size={13} />}
                label="实拍截图"
                value={`${account.images.length} 张`}
              />
              <Metric
                icon={<Store size={13} />}
                label="认证店铺"
                value="567手游店"
              />
              <Metric
                icon={<Clock3 size={13} />}
                label="最近更新"
                value={formatDate(account.updatedAt)}
              />
              <Metric
                icon={<ShieldCheck size={13} />}
                label="交易保障"
                value="闲鱼担保"
              />
            </div>
          </div>
        </div>

        {/* Trust Checklist */}
        <div className="scraps-panel space-y-2.5 rounded-md p-3.5">
          <TrustItem>商品截图与描述以详情页和闲鱼沟通确认为准</TrustItem>
          <TrustItem>付款前核对编号、价格与实拍图，谨防私下冒充</TrustItem>
          <TrustItem>虚拟商品交易请确认适龄与平台规则后再购买</TrustItem>
        </div>
      </aside>

      {/* Fixed Bottom Action Bar (Mobile & Narrow Slide-Over) */}
      <MobilePurchaseBar
        account={account}
        isModal={isModal}
        presentation={presentation}
      />

      <ImageLightbox
        downloadImage={(image) =>
          downloadImageWithWatermark(image, { text: "© 567手游店" })
        }
        images={account.images}
        labels={{ imageAlt: "账号截图预览" }}
        open={previewOpen}
        startIndex={safeSelectedImageIndex}
        onClose={() => setPreviewOpen(false)}
      />
    </Root>
  );
}

function CompactAccountSummary({
  account,
  badges,
  gameLabel,
  gameTone,
  isModal,
}: {
  account: ShopAccount;
  badges: string[];
  gameLabel: string;
  gameTone: ScrapsBadgeTone;
  isModal: boolean;
}) {
  return (
    <div
      className={cn(
        "scraps-panel overflow-hidden rounded-md",
        isModal ? "xl:hidden" : "lg:hidden",
      )}
    >
      <div className="space-y-2.5 border-b border-border p-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <ScrapsBadge tone={gameTone}>{gameLabel}</ScrapsBadge>
            <CopySerialButton compact serialNumber={account.serialNumber} />
          </div>
          <ScrapsBadge tone={getStatusTone(account.status)}>
            {getStatusLabel(account.status)}
          </ScrapsBadge>
        </div>

        <h1 className="text-base font-bold leading-snug text-foreground sm:text-lg">
          {account.title}
        </h1>

        {badges.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {badges.map((badge) => (
              <ScrapsBadge key={badge} tone="neutral">
                {badge}
              </ScrapsBadge>
            ))}
          </div>
        ) : null}
      </div>

      <div className="space-y-3 p-3.5">
        <div className="flex items-baseline justify-between gap-2">
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              当前售价
            </div>
            <div className="mt-0.5 font-mono text-3xl font-bold leading-none text-price tabular-nums">
              {formatPrice(account.price)}
            </div>
          </div>
          <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
            更新于 {formatDate(account.updatedAt)}
          </span>
        </div>

        {account.attributeValues.length > 0 ? (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {account.attributeValues.map((attribute) => (
              <div
                className="rounded-[5px] border border-border bg-background/70 px-2.5 py-2"
                key={attribute.key}
              >
                <div className="truncate text-[11px] text-muted-foreground">
                  {attribute.label}
                </div>
                <div className="mt-0.5 truncate font-mono text-sm font-semibold text-foreground tabular-nums">
                  {attribute.displayValue}
                </div>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function MobilePurchaseBar({
  account,
  isModal,
  presentation,
}: {
  account: ShopAccount;
  isModal: boolean;
  presentation: AccountDetailPresentation;
}) {
  return (
    <div
      className={cn(
        "border-t border-border bg-surface/95 px-3 py-2.5 shadow-[0_-6px_20px_rgba(16,8,40,0.1)] backdrop-blur",
        isModal
          ? "sticky bottom-0 z-20 -mx-3 -mb-3 sm:-mx-5 sm:-mb-5 xl:hidden"
          : "fixed inset-x-0 bottom-0 z-40 lg:hidden",
      )}
    >
      <div className="mx-auto grid max-w-2xl grid-cols-[auto_minmax(0,0.9fr)_minmax(0,1.1fr)] items-center gap-2 pb-[env(safe-area-inset-bottom)]">
        <div className="min-w-20 pr-1">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            售价
          </div>
          <div className="truncate font-mono text-lg font-bold leading-tight text-price tabular-nums">
            {formatPrice(account.price)}
          </div>
        </div>
        <ContactOptionsButton
          className="h-10"
          onContactClick={(method) =>
            captureAccountContactClicked(account, presentation, method)
          }
        />
        <XianyuPurchaseButton
          account={account}
          label="闲鱼购买"
          presentation={presentation}
        />
      </div>
    </div>
  );
}

function XianyuPurchaseButton({
  account,
  label,
  presentation,
}: {
  account: ShopAccount;
  label: string;
  presentation: AccountDetailPresentation;
}) {
  return account.xianyuUrl ? (
    <a
      className={scrapsButtonClassName({
        className: "h-10 w-full",
        size: "lg",
        variant: "primary",
      })}
      href={account.xianyuUrl}
      rel="noreferrer"
      target="_blank"
      title={`打开闲鱼商品：${account.serialNumber}`}
      onClick={() => captureAccountXianyuClicked(account, presentation)}
    >
      <span>{label}</span>
      <ExternalLink size={15} />
    </a>
  ) : (
    <ScrapsButton className="h-10 w-full" disabled size="lg" variant="primary">
      暂无购买链接
    </ScrapsButton>
  );
}

function AccountGallery({
  account,
  onPreview,
  onSelect,
  selectedIndex,
}: {
  account: ShopAccount;
  onPreview: () => void;
  onSelect: (index: number) => void;
  selectedIndex: number;
}) {
  const mainImage = account.images[selectedIndex] ?? account.images[0];
  const totalImages = account.images.length;

  function showPrev() {
    onSelect((selectedIndex - 1 + totalImages) % totalImages);
  }

  function showNext() {
    onSelect((selectedIndex + 1) % totalImages);
  }

  return (
    <div className="scraps-panel overflow-hidden rounded-md">
      <div className="group relative aspect-[4/3] bg-secondary sm:aspect-[16/10]">
        {mainImage ? (
          <button
            aria-label="打开当前账号截图预览"
            className="relative size-full cursor-zoom-in overflow-hidden outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
            title="点击查看大图或下载截图"
            type="button"
            onClick={onPreview}
          >
            <Image
              fill
              priority
              className="object-cover"
              sizes="(min-width: 1024px) 760px, 100vw"
              src={mainImage}
              alt={account.title}
              unoptimized
            />
            <span className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-[5px] border border-white/15 bg-[#181225]/75 px-2 py-1 text-[11px] font-medium text-white backdrop-blur-sm transition-colors group-hover:bg-[#181225]/90">
              <Expand size={12} />
              查看大图
            </span>
          </button>
        ) : (
          <div className="flex size-full items-center justify-center font-mono text-xs text-muted-foreground">
            暂无截图
          </div>
        )}

        {totalImages > 1 ? (
          <>
            <button
              aria-label="上一张截图"
              className="absolute left-2 top-1/2 grid size-8 -translate-y-1/2 cursor-pointer place-items-center rounded-md border border-white/15 bg-[#181225]/70 text-white backdrop-blur-sm transition-colors hover:bg-[#181225]/90"
              title="上一张"
              type="button"
              onClick={showPrev}
            >
              <ChevronLeft size={18} />
            </button>
            <button
              aria-label="下一张截图"
              className="absolute right-2 top-1/2 grid size-8 -translate-y-1/2 cursor-pointer place-items-center rounded-md border border-white/15 bg-[#181225]/70 text-white backdrop-blur-sm transition-colors hover:bg-[#181225]/90"
              title="下一张"
              type="button"
              onClick={showNext}
            >
              <ChevronRight size={18} />
            </button>
            <span className="pointer-events-none absolute bottom-2.5 left-2.5 rounded-[5px] border border-white/15 bg-[#181225]/75 px-2 py-0.5 font-mono text-[11px] font-medium text-white tabular-nums backdrop-blur-sm">
              {selectedIndex + 1} / {totalImages}
            </span>
          </>
        ) : null}
      </div>

      {totalImages > 1 ? (
        <div className="grid grid-cols-5 gap-1.5 border-t border-border bg-secondary/35 p-2.5 sm:grid-cols-6">
          {account.images.slice(0, 12).map((image, index) => (
            <button
              key={`${image}-${index}`}
              aria-label={`选择第 ${index + 1} 张账号截图`}
              className={cn(
                "relative aspect-[4/3] cursor-pointer overflow-hidden rounded-[5px] border bg-secondary transition-all outline-none focus-visible:ring-2 focus-visible:ring-ring",
                index === selectedIndex
                  ? "border-primary ring-2 ring-primary/40"
                  : "border-border opacity-75 hover:opacity-100",
              )}
              title={`选择第 ${index + 1} 张账号截图`}
              type="button"
              onClick={() => onSelect(index)}
            >
              <Image
                fill
                className="object-cover"
                sizes="96px"
                src={image}
                alt="账号截图缩略图"
                unoptimized
              />
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function DetailSkeleton({
  presentation = "page",
}: {
  presentation?: AccountDetailPresentation;
}) {
  const isModal = presentation === "modal";
  const Root = isModal ? "div" : "main";

  return (
    <Root
      className={cn(
        "mx-auto grid w-full gap-4",
        isModal
          ? "grid-cols-1 xl:grid-cols-[minmax(0,1.25fr)_minmax(310px,0.75fr)]"
          : "grid-cols-1 lg:grid-cols-[minmax(0,1.4fr)_minmax(340px,0.6fr)]",
      )}
    >
      <div className="scraps-panel overflow-hidden rounded-md">
        <Skeleton className="aspect-[4/3] rounded-none sm:aspect-[16/10]" />
        <div className="grid grid-cols-5 gap-1.5 p-2.5 sm:grid-cols-6">
          {Array.from({ length: 6 }).map((_, index) => (
            <Skeleton key={index} className="aspect-[4/3] rounded-[5px]" />
          ))}
        </div>
      </div>
      <div className="scraps-panel space-y-4 rounded-md p-4">
        <div className="flex justify-between">
          <Skeleton className="h-6 w-28" />
          <Skeleton className="h-6 w-16" />
        </div>
        <Skeleton className="h-7 w-full" />
        <Skeleton className="h-16 w-full" />
        <div className="grid grid-cols-2 gap-2">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      </div>
    </Root>
  );
}

function Metric({
  icon,
  label,
  value,
}: {
  icon: ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="min-w-0 rounded-[5px] border border-border bg-background/70 px-2.5 py-2">
      <div className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
        {icon}
        {label}
      </div>
      <div className="mt-0.5 truncate font-mono text-xs font-semibold text-foreground tabular-nums">
        {value}
      </div>
    </div>
  );
}

function TrustItem({ children }: { children: ReactNode }) {
  return (
    <div className="flex gap-2 text-xs leading-5 text-muted-foreground">
      <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-success-content" />
      <span>{children}</span>
    </div>
  );
}

function isAbortError(error: unknown) {
  return error instanceof Error && error.name === "AbortError";
}
