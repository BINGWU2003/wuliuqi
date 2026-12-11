"use client";

import { ACCOUNT_SORT, ACCOUNT_STATUS, DEFAULT_GAME_KEY, GAME_KEY } from "@wuliuqi/types";
import type { GameKey, PublicShopAccount, ShopAccount } from "@wuliuqi/types";
import { Badge } from "@wuliuqi/ui/components/badge";
import { Button } from "@wuliuqi/ui/components/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@wuliuqi/ui/components/card";
import { ImageLightbox } from "@wuliuqi/ui/components/image-lightbox";
import { Skeleton } from "@wuliuqi/ui/components/skeleton";
import { toast } from "@wuliuqi/ui/components/sonner";
import { Spinner } from "@wuliuqi/ui/components/spinner";
import { cn } from "@wuliuqi/ui/lib/utils";
import { downloadImageWithWatermark } from "@wuliuqi/utils/browser/image-download";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Camera,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Copy,
  ExternalLink,
  Hash,
  Layers,
  Maximize2,
  MessageSquareText,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Store,
  Zap,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  type PointerEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import { ContactOptionsButton } from "@/components/contact-options-button";
import { ProductCard } from "@/components/product-card";
import { ShopLogoMark } from "@/components/shop-logo";
import {
  buildAccountInquiryText,
  formatDate,
  formatPrice,
  getAccountHighlightTags,
  getGameDisplayLabel,
  getStatusLabel,
  type HighlightTagTone,
} from "@/lib/account-display";
import {
  captureAccountContactClicked,
  captureAccountDetailViewedOnce,
  captureAccountXianyuClicked,
  type AccountDetailPresentation,
} from "@/lib/analytics";
import { fetchAccount, fetchAccounts } from "@/lib/client-api";
import { copyText } from "@/lib/clipboard";
import { SHOP_WECHAT_ID, SHOP_XIANYU_URL } from "@/lib/contact";
import { getLastListOrigin } from "@/lib/list-state-cache";

const SWIPE_THRESHOLD = 42;

const highlightToneStyles: Record<HighlightTagTone, string> = {
  mythic:
    "border-rose-500/35 bg-rose-500/14 text-rose-700 dark:border-rose-400/35 dark:bg-rose-500/18 dark:text-rose-300",
  legendary:
    "border-amber-500/35 bg-amber-500/14 text-amber-800 dark:border-amber-400/35 dark:bg-amber-500/16 dark:text-amber-300",
  sanguosha:
    "border-emerald-500/35 bg-emerald-500/14 text-emerald-700 dark:border-emerald-400/35 dark:bg-emerald-500/16 dark:text-emerald-300",
  neutral: "border-border bg-secondary text-secondary-foreground",
};

export function AccountDetail({
  gameKey = DEFAULT_GAME_KEY,
  id,
  presentation = "page",
}: {
  gameKey?: GameKey;
  id: number | null;
  presentation?: AccountDetailPresentation;
}) {
  const router = useRouter();
  const [account, setAccount] = useState<ShopAccount | null>(null);
  const [relatedAccounts, setRelatedAccounts] = useState<PublicShopAccount[]>(
    [],
  );
  const [loading, setLoading] = useState(Boolean(id));
  const [error, setError] = useState(id ? "" : "无效的账号ID");
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [retryToken, setRetryToken] = useState(0);
  const [canGoBackToList, setCanGoBackToList] = useState(false);
  const trackedViewRef = useRef<string | null>(null);

  useEffect(() => {
    setCanGoBackToList(Boolean(getLastListOrigin()));
  }, []);

  const isCodm = gameKey === GAME_KEY.codm;
  const listHref = isCodm ? "/codm-account-page" : "/sanguosha-account-page";
  const gameTitle = isCodm ? "CODM 国际服" : "三国杀";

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

  // Fetch up to 4 related listed accounts from the same game
  useEffect(() => {
    if (!account) {
      setRelatedAccounts([]);
      return;
    }

    const controller = new AbortController();
    let active = true;
    const params = new URLSearchParams({
      game_key: account.gameKey,
      limit: "5",
      page: "1",
      sort: ACCOUNT_SORT.latest,
      status: "1",
    });

    fetchAccounts(params, { signal: controller.signal })
      .then((result) => {
        if (!active) {
          return;
        }

        setRelatedAccounts(
          result.list.filter((item) => item.id !== account.id).slice(0, 4),
        );
      })
      .catch(() => {
        if (active) {
          setRelatedAccounts([]);
        }
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [account]);

  if (loading) {
    return <DetailSkeleton />;
  }

  if (error) {
    return (
      <main className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6">
        <Card className="mx-auto max-w-2xl rounded-2xl border-destructive/30 bg-destructive/5 shadow-sm">
          <CardContent className="flex flex-col items-center gap-3 p-8 text-center">
            <div>
              <div className="text-sm font-bold text-destructive">{error}</div>
              {id ? (
                <div className="mt-1 text-xs text-muted-foreground">
                  可以重新加载账号详情，或返回市场查看其他在售账号。
                </div>
              ) : null}
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {id ? (
                <Button
                  className="h-9 rounded-lg"
                  title="重新加载账号详情"
                  type="button"
                  variant="outline"
                  onClick={() => setRetryToken((current) => current + 1)}
                >
                  {loading ? <Spinner /> : <RefreshCw size={15} />}
                  重新加载
                </Button>
              ) : null}
              <Button asChild className="h-9 rounded-lg" variant="secondary">
                <Link href={listHref}>返回{gameTitle}市场</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </main>
    );
  }

  if (!account) {
    return (
      <main className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6">
        <Card className="mx-auto max-w-2xl rounded-2xl shadow-sm">
          <CardContent className="flex flex-col items-center gap-4 p-8 text-center">
            <div className="text-sm font-semibold text-muted-foreground">
              该账号不存在或已下架
            </div>
            <Button asChild className="h-9 rounded-lg" variant="outline">
              <Link href={listHref}>浏览更多{gameTitle}账号</Link>
            </Button>
          </CardContent>
        </Card>
      </main>
    );
  }

  const highlightTags = getAccountHighlightTags(account, 4);
  const safeSelectedImageIndex = account.images[selectedImageIndex]
    ? selectedImageIndex
    : 0;
  const isListed = account.status === ACCOUNT_STATUS.listed;

  return (
    <main className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 pb-24 pt-4 sm:px-6 sm:pt-6 lg:pb-8">
      {/* Top Eldorado Breadcrumb Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <nav
          aria-label="面包屑"
          className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-muted-foreground"
        >
          <Link className="transition-colors hover:text-primary" href="/">
            首页
          </Link>
          <ChevronRight size={13} />
          <Link
            className="transition-colors hover:text-primary"
            href="/account-section"
          >
            游戏大厅
          </Link>
          <ChevronRight size={13} />
          <Link className="transition-colors hover:text-primary" href={listHref}>
            {gameTitle}账号市场
          </Link>
          <ChevronRight size={13} />
          <span className="font-mono font-bold text-foreground">
            #{account.serialNumber}
          </span>
        </nav>

        {canGoBackToList ? (
          <button
            className="inline-flex items-center gap-1 text-xs font-bold text-muted-foreground transition-colors hover:text-primary"
            type="button"
            onClick={() => router.back()}
          >
            <ArrowLeft size={14} />
            <span>返回上一页</span>
          </button>
        ) : (
          <Link
            className="inline-flex items-center gap-1 text-xs font-bold text-muted-foreground transition-colors hover:text-primary"
            href={listHref}
          >
            <ArrowLeft size={14} />
            <span>返回{gameTitle}列表</span>
          </Link>
        )}
      </div>

      {/* Main Eldorado 2-Column Offer Detail Grid */}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.42fr)_minmax(350px,0.58fr)]">
        {/* Left Main Content (Gallery First on Mobile!) */}
        <section className="min-w-0 space-y-5">
          <AccountGallery
            account={account}
            selectedIndex={safeSelectedImageIndex}
            onPreview={() => setPreviewOpen(true)}
            onSelect={setSelectedImageIndex}
          />

          {/* Mobile Summary & Quick Actions beneath Gallery */}
          <MobileAccountSummary
            account={account}
            highlightTags={highlightTags}
            isListed={isListed}
          />

          {/* Structured Account Specifications Grid */}
          <Card className="rounded-2xl border-border bg-card shadow-xs">
            <CardHeader className="border-b border-border/80 px-4 py-3.5 sm:px-5">
              <CardTitle className="flex items-center gap-2 text-sm font-extrabold sm:text-base">
                <Layers className="text-primary" size={16} />
                账号核心参数与规格
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 sm:p-5">
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                <SpecCell
                  icon={<Hash size={13} />}
                  label="账号编号"
                  mono
                  value={account.serialNumber}
                />
                <SpecCell
                  icon={<Camera size={13} />}
                  label="实拍截图"
                  value={`${account.images.length} 张高清图`}
                />
                <SpecCell
                  icon={<Clock3 size={13} />}
                  label="最近更新"
                  value={formatDate(account.updatedAt)}
                />
                {account.attributeValues.map((attribute) => (
                  <SpecCell
                    key={attribute.key}
                    label={`${attribute.label}${!attribute.enabled ? "（已停用）" : ""}`}
                    value={attribute.displayValue}
                  />
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Account Detailed Description */}
          <Card className="rounded-2xl border-border bg-card shadow-xs">
            <CardHeader className="border-b border-border/80 px-4 py-3.5 sm:px-5">
              <CardTitle className="text-sm font-extrabold sm:text-base">
                账号详细说明
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 sm:p-5">
              <div
                className="min-h-20 rounded-xl border border-border/70 bg-background/70 p-4 text-sm leading-7 text-foreground/90 break-words"
                dangerouslySetInnerHTML={{ __html: account.description || "-" }}
              />
            </CardContent>
          </Card>

          {/* Trade Reminder */}
          <Card className="rounded-2xl border-amber-500/30 bg-amber-500/8 shadow-xs">
            <CardHeader className="border-b border-amber-500/20 px-4 py-3.5 sm:px-5">
              <CardTitle className="flex items-center gap-2 text-sm font-extrabold text-amber-800 sm:text-base dark:text-amber-300">
                <AlertTriangle size={16} />
                交易提醒与购前须知
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 p-4 text-xs leading-6 text-amber-950/85 sm:p-5 sm:text-sm sm:leading-7 dark:text-amber-100/85">
              <p>
                购买请点击「闲鱼购买」跳转官方店铺{" "}
                <strong className="font-bold">567手游店</strong>；私下咨询或分期预定请认准唯一微信号：
                <strong className="font-mono font-bold">{SHOP_WECHAT_ID}</strong>。
              </p>
              <p>购买账号支持分期、预定服务，拍前请先核对编号与最新库存。</p>
              <p>国家法律规定，未成年人不能参与虚拟物品交易。</p>
              <p>数字化商品根据商品性质不支持七天无理由退货及三包服务。</p>
            </CardContent>
          </Card>
        </section>

        {/* Desktop Right Sticky Eldorado Buy Box Column */}
        <aside className="hidden space-y-4 lg:sticky lg:top-20 lg:block lg:self-start">
          {/* Primary Buy Box Card */}
          <Card className="overflow-hidden rounded-2xl border-border bg-card shadow-xl shadow-black/20">
            <div className="h-1 w-full bg-gradient-to-r from-primary via-amber-400 to-orange-500" />

            <CardHeader className="space-y-3 border-b border-border/80 p-5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-1.5">
                  <span className="rounded-md border border-border bg-muted px-2 py-0.5 text-[11px] font-extrabold text-foreground">
                    {getGameDisplayLabel(account.gameKey)}
                  </span>
                  <CopySerialPill serialNumber={account.serialNumber} />
                </div>
                <Badge
                  className={cn(
                    "shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold",
                    isListed
                      ? "border-emerald-500/35 bg-emerald-500/14 text-emerald-700 dark:text-emerald-400"
                      : "border-border bg-muted text-muted-foreground",
                  )}
                  variant="outline"
                >
                  {getStatusLabel(account.status)}
                </Badge>
              </div>

              <h1 className="text-lg font-black leading-snug tracking-tight text-foreground">
                {account.title}
              </h1>

              {highlightTags.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {highlightTags.map((tag) => (
                    <span
                      key={tag.label}
                      className={cn(
                        "inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-bold",
                        highlightToneStyles[tag.tone],
                      )}
                    >
                      {tag.label}
                    </span>
                  ))}
                </div>
              ) : null}
            </CardHeader>

            <CardContent className="space-y-4 p-5">
              {/* Price Display */}
              <div className="flex items-end justify-between rounded-xl border border-border bg-background/80 px-4 py-3.5">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    一口价 · 闲鱼担保
                  </div>
                  <div className="mt-0.5 font-mono text-3xl font-black tracking-tight text-price">
                    {formatPrice(account.price)}
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/14 px-2.5 py-1 text-[11px] font-extrabold text-emerald-600 dark:text-emerald-400">
                  <Zap size={12} />
                  支持验号
                </span>
              </div>

              {/* Primary Eldorado Gold CTA + Secondary Actions */}
              <div className="space-y-2.5">
                <XianyuPurchaseButton
                  account={account}
                  label="前往闲鱼立即购买"
                  presentation={presentation}
                />
                <div className="grid grid-cols-2 gap-2">
                  <ContactOptionsButton
                    className="h-10 text-xs"
                    onContactClick={(method) =>
                      captureAccountContactClicked(account, presentation, method)
                    }
                    variant="outline"
                  />
                  <CopyInquiryButton account={account} />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Eldorado TradeShield Escrow Protection Card */}
          <Card className="rounded-2xl border-emerald-500/30 bg-card shadow-xs">
            <CardContent className="space-y-2.5 p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-extrabold text-emerald-600 dark:text-emerald-400">
                  <ShieldCheck size={17} />
                  <span>TradeShield · 闲鱼平台护航</span>
                </div>
                <span className="rounded bg-emerald-500/14 px-1.5 py-0.5 text-[10px] font-extrabold text-emerald-600 dark:text-emerald-400">
                  担保交易
                </span>
              </div>
              <TrustItem>闲鱼平台资金托管，验号换绑无误后再确认收货</TrustItem>
              <TrustItem>购买前可核验编号、实时库存与完整仓库截图</TrustItem>
              <TrustItem>支持高配号预定留号与灵活分期沟通</TrustItem>
            </CardContent>
          </Card>

          {/* Verified Official Seller Card */}
          <Card className="rounded-2xl border-border bg-card shadow-xs">
            <CardContent className="space-y-3 p-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <ShopLogoMark size={42} />
                  <div>
                    <div className="flex items-center gap-1.5 text-sm font-extrabold">
                      <span>567手游店</span>
                      <BadgeCheck className="text-emerald-500" size={15} />
                    </div>
                    <div className="text-[11px] font-medium text-muted-foreground">
                      官方认证自营 · 售前一对一答疑
                    </div>
                  </div>
                </div>
                <Store className="text-muted-foreground" size={16} />
              </div>

              <a
                className="flex items-center justify-between rounded-lg border border-border bg-background/70 px-3 py-2 text-xs font-bold text-foreground transition-colors hover:border-primary/60 hover:text-primary"
                href={SHOP_XIANYU_URL}
                rel="noreferrer"
                target="_blank"
              >
                <span>查看闲鱼官方店铺主页</span>
                <ExternalLink size={13} />
              </a>
            </CardContent>
          </Card>
        </aside>
      </div>

      {/* Bottom Related Same-Game Offers */}
      {relatedAccounts.length > 0 ? (
        <section className="space-y-4 border-t border-border pt-8">
          <div className="flex items-end justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-primary">
                <Sparkles size={14} />
                More Offers
              </div>
              <h2 className="mt-1 text-lg font-extrabold tracking-tight sm:text-xl">
                更多{gameTitle}在售账号
              </h2>
            </div>
            <Link
              className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline sm:text-sm"
              href={listHref}
            >
              <span>查看全部</span>
              <ArrowRight size={14} />
            </Link>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4">
            {relatedAccounts.map((item) => (
              <ProductCard key={item.id} account={item} />
            ))}
          </div>
        </section>
      ) : null}

      <MobilePurchaseBar account={account} presentation={presentation} />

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
    </main>
  );
}

function SpecCell({
  icon,
  label,
  mono = false,
  value,
}: {
  icon?: ReactNode;
  label: string;
  mono?: boolean;
  value: string;
}) {
  return (
    <div className="min-w-0 rounded-xl border border-border/80 bg-background/70 px-3 py-2.5">
      <div className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
        {icon}
        <span className="truncate">{label}</span>
      </div>
      <div
        className={cn(
          "mt-1 truncate text-sm font-extrabold text-foreground",
          mono && "font-mono",
        )}
      >
        {value}
      </div>
    </div>
  );
}

function CopySerialPill({ serialNumber }: { serialNumber: string }) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    const ok = await copyText(serialNumber);
    if (ok) {
      setCopied(true);
      toast.success(`已复制编号：${serialNumber}`);
      window.setTimeout(() => setCopied(false), 1600);
    } else {
      toast.error("复制失败");
    }
  }

  return (
    <button
      className={cn(
        "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[11px] font-bold transition-colors",
        copied
          ? "border-emerald-500/40 bg-emerald-500/14 text-emerald-600 dark:text-emerald-400"
          : "border-border bg-background/80 text-muted-foreground hover:border-primary/60 hover:text-foreground",
      )}
      title="点击复制账号编号"
      type="button"
      onClick={handleCopy}
    >
      <Hash size={11} />
      <span className="truncate">{serialNumber}</span>
      {copied ? <Check size={11} /> : <Copy size={11} />}
    </button>
  );
}

function CopyInquiryButton({
  account,
  className,
}: {
  account: ShopAccount;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    const text = buildAccountInquiryText(account);
    const ok = await copyText(text);

    if (ok) {
      setCopied(true);
      toast.success("已复制咨询话术，打开闲鱼或微信可直接粘贴发送");
      window.setTimeout(() => setCopied(false), 1800);
    } else {
      toast.error("复制失败，请手动复制编号");
    }
  }

  return (
    <Button
      className={cn(
        "h-10 w-full rounded-lg border-border bg-secondary/80 text-xs font-bold hover:border-primary/60 hover:bg-accent",
        copied && "border-emerald-500/50 text-emerald-600 dark:text-emerald-400",
        className,
      )}
      title="复制包含编号、标题与价格的问询话术"
      type="button"
      variant="outline"
      onClick={handleCopy}
    >
      {copied ? <Check size={15} /> : <MessageSquareText size={15} />}
      <span>{copied ? "话术已复制" : "复制咨询话术"}</span>
    </Button>
  );
}

function MobileAccountSummary({
  account,
  highlightTags,
  isListed,
}: {
  account: ShopAccount;
  highlightTags: ReturnType<typeof getAccountHighlightTags>;
  isListed: boolean;
}) {
  return (
    <Card className="overflow-hidden rounded-2xl border-border bg-card shadow-xs lg:hidden">
      <div className="h-1 w-full bg-gradient-to-r from-primary via-amber-400 to-orange-500" />
      <CardHeader className="space-y-2.5 border-b border-border/80 p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="rounded-md border border-border bg-muted px-2 py-0.5 text-[11px] font-extrabold">
              {getGameDisplayLabel(account.gameKey)}
            </span>
            <CopySerialPill serialNumber={account.serialNumber} />
          </div>
          <Badge
            className={cn(
              "shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold",
              isListed
                ? "border-emerald-500/35 bg-emerald-500/14 text-emerald-700 dark:text-emerald-400"
                : "border-border bg-muted text-muted-foreground",
            )}
            variant="outline"
          >
            {getStatusLabel(account.status)}
          </Badge>
        </div>

        <h1 className="text-lg font-black leading-snug text-foreground">
          {account.title}
        </h1>

        {highlightTags.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {highlightTags.map((tag) => (
              <span
                key={tag.label}
                className={cn(
                  "inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-bold",
                  highlightToneStyles[tag.tone],
                )}
              >
                {tag.label}
              </span>
            ))}
          </div>
        ) : null}
      </CardHeader>

      <CardContent className="space-y-3.5 p-4">
        <div className="flex items-end justify-between gap-2">
          <div>
            <div className="text-[11px] font-bold text-muted-foreground">
              一口价 · 闲鱼担保
            </div>
            <div className="mt-0.5 font-mono text-3xl font-black tracking-tight text-price">
              {formatPrice(account.price)}
            </div>
          </div>
          <CopyInquiryButton account={account} className="w-auto px-3" />
        </div>

        {/* Mobile TradeShield & Official Seller Strip */}
        <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/8 px-3 py-2 text-xs">
          <span className="inline-flex items-center gap-1.5 font-bold text-emerald-700 dark:text-emerald-400">
            <ShieldCheck size={15} />
            <span>TradeShield 闲鱼担保</span>
          </span>
          <span className="inline-flex items-center gap-1 font-bold text-foreground">
            <BadgeCheck className="text-emerald-500" size={14} />
            567手游店
          </span>
        </div>
      </CardContent>
    </Card>
  );
}

function MobilePurchaseBar({
  account,
  presentation,
}: {
  account: ShopAccount;
  presentation: AccountDetailPresentation;
}) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-header/95 px-3 py-2.5 shadow-[0_-10px_28px_rgba(0,0,0,0.3)] backdrop-blur-md lg:hidden">
      <div className="mx-auto grid max-w-2xl grid-cols-[auto_minmax(0,0.85fr)_minmax(0,1.25fr)] items-center gap-2 pb-[env(safe-area-inset-bottom)]">
        <div className="min-w-20 pr-1">
          <div className="text-[10px] font-bold text-muted-foreground">
            担保价
          </div>
          <div className="truncate font-mono text-lg font-black text-price">
            {formatPrice(account.price)}
          </div>
        </div>
        <ContactOptionsButton
          className="h-11 text-xs"
          onContactClick={(method) =>
            captureAccountContactClicked(account, presentation, method)
          }
          variant="outline"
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
    <Button
      asChild
      className="h-11 w-full rounded-xl bg-primary font-black text-primary-foreground shadow-md shadow-primary/25 hover:bg-primary/90 dark:bg-primary dark:text-primary-foreground dark:hover:bg-primary/90"
    >
      <a
        href={account.xianyuUrl}
        rel="noreferrer"
        target="_blank"
        title={`打开闲鱼商品：${account.serialNumber}`}
        onClick={() => captureAccountXianyuClicked(account, presentation)}
      >
        {label}
        <ExternalLink size={16} />
      </a>
    </Button>
  ) : (
    <Button
      className="h-11 w-full rounded-xl font-bold"
      disabled
      variant="secondary"
    >
      暂无闲鱼直链（请联系卖家）
    </Button>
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
  const images = account.images;
  const totalImages = images.length;
  const mainImage = images[selectedIndex] ?? images[0];
  const dragStartXRef = useRef<number | null>(null);
  const draggedRef = useRef(false);
  const thumbRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    const activeThumb = thumbRefs.current[selectedIndex];
    activeThumb?.scrollIntoView({
      behavior: "smooth",
      block: "nearest",
      inline: "center",
    });
  }, [selectedIndex]);

  function showPrevious() {
    if (totalImages < 2) {
      return;
    }
    onSelect((selectedIndex - 1 + totalImages) % totalImages);
  }

  function showNext() {
    if (totalImages < 2) {
      return;
    }
    onSelect((selectedIndex + 1) % totalImages);
  }

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    if (totalImages < 2) {
      return;
    }
    dragStartXRef.current = event.clientX;
    draggedRef.current = false;
  }

  function handlePointerUp(event: PointerEvent<HTMLDivElement>) {
    if (dragStartXRef.current === null) {
      return;
    }

    const deltaX = event.clientX - dragStartXRef.current;
    dragStartXRef.current = null;

    if (Math.abs(deltaX) >= SWIPE_THRESHOLD) {
      draggedRef.current = true;
      if (deltaX > 0) {
        showPrevious();
      } else {
        showNext();
      }
    }
  }

  return (
    <Card className="overflow-hidden rounded-2xl border-border bg-card shadow-sm">
      <div
        className="group relative aspect-[4/3] select-none bg-header sm:aspect-[16/10]"
        style={{ touchAction: "pan-y" }}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
      >
        {mainImage ? (
          <button
            aria-label="打开当前账号截图大图预览"
            className="relative size-full overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
            title="点击查看大图与保存水印图"
            type="button"
            onClick={() => {
              if (draggedRef.current) {
                draggedRef.current = false;
                return;
              }
              onPreview();
            }}
          >
            <Image
              fill
              priority
              className="object-cover"
              draggable={false}
              sizes="(min-width: 1024px) 840px, 100vw"
              src={mainImage}
              alt={`${account.title} - 截图 ${selectedIndex + 1}`}
              unoptimized
            />
          </button>
        ) : (
          <div className="flex size-full items-center justify-center text-sm text-muted-foreground">
            暂无图片
          </div>
        )}

        {totalImages > 1 ? (
          <>
            <button
              aria-label="上一张截图"
              className="absolute left-3 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-full border border-white/15 bg-black/60 text-white backdrop-blur-md transition-all hover:border-primary/70 hover:bg-black/85 hover:text-primary sm:size-10"
              title="上一张"
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                showPrevious();
              }}
            >
              <ChevronLeft size={20} />
            </button>
            <button
              aria-label="下一张截图"
              className="absolute right-3 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-full border border-white/15 bg-black/60 text-white backdrop-blur-md transition-all hover:border-primary/70 hover:bg-black/85 hover:text-primary sm:size-10"
              title="下一张"
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                showNext();
              }}
            >
              <ChevronRight size={20} />
            </button>
          </>
        ) : null}

        {totalImages > 0 ? (
          <div className="pointer-events-none absolute inset-x-3 bottom-3 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-black/70 px-3 py-1 text-[11px] font-bold text-white backdrop-blur-md">
              <Maximize2 size={12} />
              <span>点击查看大图</span>
            </span>
            <span className="rounded-full bg-black/75 px-3 py-1 font-mono text-xs font-extrabold text-white backdrop-blur-md">
              {selectedIndex + 1} / {totalImages}
            </span>
          </div>
        ) : null}
      </div>

      {/* Horizontal Scrollable Full Thumbnail Strip */}
      {totalImages > 1 ? (
        <div className="border-t border-border/80 bg-header/60 p-2.5 sm:p-3">
          <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-0.5">
            {images.map((image, index) => {
              const active = index === selectedIndex;
              return (
                <button
                  key={`${image}-${index}`}
                  ref={(node) => {
                    thumbRefs.current[index] = node;
                  }}
                  aria-label={`选择第 ${index + 1} 张账号截图`}
                  aria-current={active ? "true" : undefined}
                  className={cn(
                    "relative size-14 shrink-0 overflow-hidden rounded-lg border bg-muted transition-all sm:size-16",
                    active
                      ? "border-primary ring-2 ring-primary ring-offset-1 ring-offset-card"
                      : "border-border/80 opacity-70 hover:opacity-100",
                  )}
                  title={`第 ${index + 1} 张`}
                  type="button"
                  onClick={() => onSelect(index)}
                >
                  <Image
                    fill
                    className="object-cover"
                    sizes="64px"
                    src={image}
                    alt={`账号缩略图 ${index + 1}`}
                    unoptimized
                  />
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </Card>
  );
}

function DetailSkeleton() {
  return (
    <main className="mx-auto w-full max-w-7xl space-y-6 px-4 py-6 sm:px-6">
      <Skeleton className="h-4 w-56" />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.42fr)_minmax(350px,0.58fr)]">
        <Card className="overflow-hidden rounded-2xl border-border bg-card shadow-xs">
          <Skeleton className="aspect-[4/3] rounded-none sm:aspect-[16/10]" />
          <CardContent className="flex gap-2 p-3">
            {Array.from({ length: 6 }).map((_, index) => (
              <Skeleton
                key={index}
                className="size-14 shrink-0 rounded-lg sm:size-16"
              />
            ))}
          </CardContent>
        </Card>
        <Card className="rounded-2xl border-border bg-card shadow-xs">
          <CardContent className="space-y-4 p-5">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-7 w-full" />
            <Skeleton className="h-16 w-full rounded-xl" />
            <Skeleton className="h-11 w-full rounded-xl" />
            <div className="grid grid-cols-2 gap-2">
              <Skeleton className="h-10 rounded-lg" />
              <Skeleton className="h-10 rounded-lg" />
            </div>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}

function TrustItem({ children }: { children: ReactNode }) {
  return (
    <div className="flex gap-2 text-xs leading-5 text-muted-foreground">
      <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-emerald-500" />
      <span>{children}</span>
    </div>
  );
}

function isAbortError(error: unknown) {
  return error instanceof Error && error.name === "AbortError";
}
