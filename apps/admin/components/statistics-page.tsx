"use client";

import type {
  AdminAccount,
  AdminAccountStatistics,
  AdminAccountStatisticsStatus,
  GameKey,
} from "@wuliuqi/types";
import {
  ACCOUNT_STATUS,
  ACCOUNT_STATUS_LABELS,
  DEFAULT_GAME_KEY,
  GAME_KEY,
} from "@wuliuqi/types";
import { Button } from "@wuliuqi/ui/components/button";
import { Skeleton } from "@wuliuqi/ui/components/skeleton";
import { Spinner } from "@wuliuqi/ui/components/spinner";
import { toast } from "@wuliuqi/ui/components/sonner";
import {
  CircleDollarSign,
  Gamepad2,
  PackageCheck,
  PackageMinus,
  PackageSearch,
  PackageX,
  RefreshCw,
  Store,
  Swords,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AccountStatusBadge } from "@/components/status-badge";
import {
  CopyableText,
  StudioPageHeader,
  StudioSectionPanel,
  StudioSegmentedControl,
} from "@/components/studio-primitives";
import { fetchAccountStatistics } from "@/lib/client-api";
import { errorMessage } from "@/lib/feedback";
import { formatDate, formatPrice } from "@/lib/format";

type Metric = {
  label: string;
  value: string;
  detail: string;
  icon: LucideIcon;
  accent?: "brand" | "default";
};

const gameOptions: Array<{
  label: string;
  value: GameKey;
  icon: typeof Gamepad2;
}> = [
  { label: "CODM", value: GAME_KEY.codm, icon: Gamepad2 },
  { label: "三国杀", value: GAME_KEY.sanguosha, icon: Swords },
];

export function StatisticsPage() {
  const [gameKey, setGameKey] = useState<GameKey>(DEFAULT_GAME_KEY);
  const [statistics, setStatistics] = useState<AdminAccountStatistics | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const loadStatistics = useCallback(
    async (refresh = false) => {
      if (refresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      setError("");

      try {
        setStatistics(await fetchAccountStatistics(gameKey));
      } catch (loadError) {
        const message = errorMessage(loadError, "加载统计失败");
        setError(message);
        toast.error(message);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [gameKey],
  );

  useEffect(() => {
    void loadStatistics();
  }, [loadStatistics]);

  if (loading && !statistics) {
    return <StatisticsSkeleton />;
  }

  return (
    <div className="space-y-4">
      <StudioPageHeader
        actions={
          <>
            <StudioSegmentedControl
              ariaLabel="选择游戏"
              options={gameOptions}
              value={gameKey}
              onChange={setGameKey}
            />
            <Button
              className="h-8 gap-1.5 text-xs"
              disabled={refreshing}
              size="sm"
              type="button"
              variant="outline"
              onClick={() => void loadStatistics(true)}
            >
              {refreshing ? (
                <Spinner className="size-3.5" />
              ) : (
                <RefreshCw className="size-3.5" />
              )}
              {refreshing ? "刷新中..." : "刷新"}
            </Button>
          </>
        }
        description="按游戏汇总账号库存结构、销售营收、成本利润及重点运营列表"
        title="业务统计"
      />

      {error ? (
        <div className="rounded-md border border-destructive/30 bg-destructive/10 px-4 py-3 text-xs text-destructive">
          {error}
        </div>
      ) : null}

      {statistics ? <StatisticsContent statistics={statistics} /> : null}
    </div>
  );
}

function StatisticsContent({
  statistics,
}: {
  statistics: AdminAccountStatistics;
}) {
  const metrics: Metric[] = [
    {
      label: "账号总数",
      value: String(statistics.summary.totalCount),
      detail: `总成本 ${formatPrice(statistics.summary.totalCost)}`,
      icon: PackageSearch,
    },
    {
      label: ACCOUNT_STATUS_LABELS[ACCOUNT_STATUS.listed],
      value: String(statistics.summary.listedCount),
      detail: `标价 ${formatPrice(statistics.summary.listedValue)}`,
      icon: Store,
      accent: "brand",
    },
    {
      label: ACCOUNT_STATUS_LABELS[ACCOUNT_STATUS.unlisted],
      value: String(statistics.summary.unlistedCount),
      detail: `标价 ${formatPrice(statistics.summary.unlistedValue)}`,
      icon: PackageMinus,
    },
    {
      label: ACCOUNT_STATUS_LABELS[ACCOUNT_STATUS.sold],
      value: String(statistics.summary.soldCount),
      detail: `成交额 ${formatPrice(statistics.summary.soldRevenue)}`,
      icon: PackageCheck,
    },
    {
      label: "可售标价",
      value: formatPrice(statistics.summary.availableValue),
      detail: `库存成本 ${formatPrice(statistics.summary.availableCost)}`,
      icon: CircleDollarSign,
    },
    {
      label: "可售预估利润",
      value: formatPrice(statistics.summary.availableEstimatedProfit),
      detail: "已上架与已下架账号标价减成本",
      icon: PackageSearch,
    },
    {
      label: "已售成交额",
      value: formatPrice(statistics.summary.soldRevenue),
      detail: `已售成本 ${formatPrice(statistics.summary.soldCost)}`,
      icon: PackageCheck,
    },
    {
      label: "已售毛利润",
      value: formatPrice(statistics.summary.soldProfit),
      detail: "成交价减成本",
      icon: PackageX,
      accent: "brand",
    },
  ];

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {metrics.map((metric) => (
          <MetricCard key={metric.label} metric={metric} />
        ))}
      </div>

      <div className="grid gap-3 lg:grid-cols-3">
        <DistributionCard
          label="数量"
          rows={statistics.statusBreakdown}
          value={(row) => row.count}
          valueLabel={(row) => `${row.count} 个`}
        />
        <DistributionCard
          label="金额"
          rows={statistics.statusBreakdown}
          value={(row) => row.totalValue}
          valueLabel={(row) => formatPrice(row.totalValue)}
        />
        <DistributionCard
          label="成本"
          rows={statistics.statusBreakdown}
          value={(row) => row.totalCost}
          valueLabel={(row) => formatPrice(row.totalCost)}
        />
      </div>

      <div className="grid gap-3 xl:grid-cols-3">
        <AccountListCard
          accounts={statistics.recentSold}
          description="已售账号按最近更新时间倒序排列"
          title="最近售出"
        />
        <AccountListCard
          accounts={statistics.highValueAvailable}
          description="已上架和已下架账号按标价从高到低排列"
          title="高价未售"
        />
        <AccountListCard
          accounts={statistics.staleListed}
          description="已上架账号按最近更新时间正序排列"
          title="长期未更新"
        />
      </div>
    </div>
  );
}

function MetricCard({ metric }: { metric: Metric }) {
  const Icon = metric.icon;

  return (
    <div className="rounded-md border border-border bg-card p-4 transition-colors hover:border-border-strong">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-muted-foreground">
          {metric.label}
        </span>
        <span className="grid size-7 shrink-0 place-items-center rounded-sm border border-border bg-surface-subtle text-muted-foreground">
          <Icon className="size-3.5" />
        </span>
      </div>
      <div
        className={
          metric.accent === "brand"
            ? "mt-2 truncate font-mono text-2xl font-medium tracking-tight tabular-nums text-brand-accent"
            : "mt-2 truncate font-mono text-2xl font-medium tracking-tight tabular-nums text-foreground"
        }
      >
        {metric.value}
      </div>
      <div className="mt-1 truncate font-mono text-[11px] tabular-nums text-muted-foreground">
        {metric.detail}
      </div>
    </div>
  );
}

function DistributionCard({
  label,
  rows,
  value,
  valueLabel,
}: {
  label: string;
  rows: AdminAccountStatisticsStatus[];
  value: (row: AdminAccountStatisticsStatus) => number;
  valueLabel: (row: AdminAccountStatisticsStatus) => string;
}) {
  const maxValue = Math.max(0, ...rows.map(value));

  return (
    <StudioSectionPanel bodyClassName="space-y-3" title={`状态${label}分布`}>
      {rows.map((row) => {
        const rowValue = value(row);
        const width =
          maxValue > 0 ? Math.max(3, (rowValue / maxValue) * 100) : 0;

        return (
          <div className="space-y-1.5" key={`${label}-${row.status}`}>
            <div className="flex items-center justify-between gap-3 text-xs">
              <span className="font-medium text-foreground">{row.label}</span>
              <span className="font-mono tabular-nums text-muted-foreground">
                {valueLabel(row)}
              </span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-surface-subtle">
              <div
                className="h-full rounded-full bg-brand-accent transition-[width] duration-300"
                style={{ width: `${width}%` }}
              />
            </div>
          </div>
        );
      })}
    </StudioSectionPanel>
  );
}

function AccountListCard({
  accounts,
  description,
  title,
}: {
  accounts: AdminAccount[];
  description: string;
  title: string;
}) {
  return (
    <StudioSectionPanel
      bodyClassName="divide-y divide-border/70 p-0"
      description={description}
      title={title}
    >
      {accounts.length === 0 ? (
        <div className="px-4 py-10 text-center text-xs text-muted-foreground">
          暂无数据
        </div>
      ) : (
        accounts.map((account) => (
          <div
            className="px-4 py-3 transition-colors hover:bg-surface-hover/50"
            key={account.id}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="truncate text-[13px] font-medium text-foreground">
                  {account.title}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <CopyableText
                    className="rounded-sm border border-border bg-surface-subtle px-1.5 text-[11px] text-foreground"
                    label="序列号"
                    value={account.serialNumber}
                  />
                  <AccountStatusBadge status={account.status} />
                </div>
              </div>
              <div className="shrink-0 text-right font-mono text-[13px] font-medium tabular-nums text-price">
                {formatPrice(
                  account.status === ACCOUNT_STATUS.sold
                    ? (account.soldPrice ?? 0)
                    : account.price,
                )}
                <div className="mt-0.5 text-[11px] font-normal text-muted-foreground">
                  {account.status === ACCOUNT_STATUS.sold
                    ? `利润 ${formatPrice(account.profit ?? 0)}`
                    : `成本 ${formatPrice(account.costPrice)}`}
                </div>
              </div>
            </div>
            <div className="mt-2 flex items-center justify-between gap-3 text-[11px] text-muted-foreground">
              <span className="font-mono tabular-nums">
                更新 {formatDate(account.updatedAt)}
              </span>
              {account.status === ACCOUNT_STATUS.sold ? (
                <Link
                  className="font-medium text-brand-accent hover:underline"
                  href={`/accounts/${account.id}/edit?game_key=${account.gameKey}&mode=view`}
                  scroll={false}
                >
                  查看
                </Link>
              ) : (
                <Link
                  className="font-medium text-brand-accent hover:underline"
                  href={`/accounts/${account.id}/edit?game_key=${account.gameKey}`}
                  scroll={false}
                >
                  编辑
                </Link>
              )}
            </div>
          </div>
        ))
      )}
    </StudioSectionPanel>
  );
}

function StatisticsSkeleton() {
  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <Skeleton className="h-6 w-28" />
          <Skeleton className="h-3.5 w-64" />
        </div>
        <Skeleton className="h-8 w-44" />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 8 }).map((_, index) => (
          <Skeleton className="h-24" key={index} />
        ))}
      </div>
      <div className="grid gap-3 lg:grid-cols-3">
        <Skeleton className="h-48" />
        <Skeleton className="h-48" />
        <Skeleton className="h-48" />
      </div>
      <div className="grid gap-3 xl:grid-cols-3">
        <Skeleton className="h-64" />
        <Skeleton className="h-64" />
        <Skeleton className="h-64" />
      </div>
    </div>
  );
}
