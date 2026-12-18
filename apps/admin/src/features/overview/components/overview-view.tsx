"use client";

import { useQuery } from "@tanstack/react-query";
import {
  ACCOUNT_STATUS,
  ACCOUNT_STATUS_LABELS,
  DEFAULT_GAME_KEY,
  type AdminAccount,
  type AdminAccountStatistics,
} from "@wuliuqi/types";
import Link from "next/link";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Label,
  Pie,
  PieChart,
  XAxis,
  YAxis,
} from "recharts";
import { Icons, type Icon } from "@/components/icons";
import PageContainer from "@/components/layout/page-container";
import { AccountStatusBadge } from "@/components/status-badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  type ChartConfig,
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import { Skeleton } from "@/components/ui/skeleton";
import { fetchAccountStatistics } from "@/lib/client-api";
import { errorMessage } from "@/lib/feedback";
import { formatDate, formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";

const STATUS_CHART_COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
];

const barChartConfig = {
  totalValue: {
    label: "标价 / 成交额",
    color: "var(--chart-1)",
  },
  totalCost: {
    label: "成本总额",
    color: "var(--chart-2)",
  },
} satisfies ChartConfig;

const pieChartConfig = {
  count: {
    label: "账号数量",
  },
  listed: {
    label: ACCOUNT_STATUS_LABELS[ACCOUNT_STATUS.listed],
    color: "var(--chart-1)",
  },
  unlisted: {
    label: ACCOUNT_STATUS_LABELS[ACCOUNT_STATUS.unlisted],
    color: "var(--chart-2)",
  },
  sold: {
    label: ACCOUNT_STATUS_LABELS[ACCOUNT_STATUS.sold],
    color: "var(--chart-3)",
  },
} satisfies ChartConfig;

export function OverviewView() {
  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ["statistics", "accounts", DEFAULT_GAME_KEY],
    queryFn: () => fetchAccountStatistics(DEFAULT_GAME_KEY),
  });

  return (
    <PageContainer
      pageTitle="业务统计"
      pageDescription="实时查看账号库存结构、销售营收、毛利表现与重点运营列表。"
      pageHeaderAction={
        <Button
          variant="outline"
          disabled={isFetching}
          onClick={() => void refetch()}
        >
          <Icons.refresh
            className={cn("size-4", isFetching && "animate-spin")}
          />
          {isFetching ? "刷新中..." : "刷新数据"}
        </Button>
      }
    >
      <div className="space-y-6">
        {error ? (
          <Alert variant="destructive">
            <Icons.alertCircle className="size-4" />
            <AlertTitle>加载统计失败</AlertTitle>
            <AlertDescription>
              {errorMessage(error, "无法获取最新统计数据")}
            </AlertDescription>
          </Alert>
        ) : null}

        {isLoading && !data ? (
          <OverviewSkeleton />
        ) : data ? (
          <OverviewContent data={data} />
        ) : null}
      </div>
    </PageContainer>
  );
}

function OverviewContent({ data }: { data: AdminAccountStatistics }) {
  const { summary } = data;

  const primaryCards: Array<{
    title: string;
    value: string;
    badge: string;
    footer: string;
    icon: Icon;
  }> = [
    {
      title: "账号总数",
      value: String(summary.totalCount),
      badge: `在架 ${summary.listedCount}`,
      footer: `总成本 ${formatPrice(summary.totalCost)}`,
      icon: Icons.package,
    },
    {
      title: "可售标价总额",
      value: formatPrice(summary.availableValue),
      badge: `未售 ${summary.listedCount + summary.unlistedCount}`,
      footer: `库存成本 ${formatPrice(summary.availableCost)}`,
      icon: Icons.store,
    },
    {
      title: "已售成交额",
      value: formatPrice(summary.soldRevenue),
      badge: `已售 ${summary.soldCount} 单`,
      footer: `已售成本 ${formatPrice(summary.soldCost)}`,
      icon: Icons.currencyYen,
    },
    {
      title: "已售毛利润",
      value: formatPrice(summary.soldProfit),
      badge:
        summary.soldRevenue > 0
          ? `毛利率 ${((summary.soldProfit / summary.soldRevenue) * 100).toFixed(1)}%`
          : "暂无成交",
      footer: `可售预估利润 ${formatPrice(summary.availableEstimatedProfit)}`,
      icon: Icons.trendingUp,
    },
  ];

  const secondaryMetrics = [
    {
      label: ACCOUNT_STATUS_LABELS[ACCOUNT_STATUS.listed],
      value: `${summary.listedCount} 个`,
      sub: `标价 ${formatPrice(summary.listedValue)}`,
    },
    {
      label: ACCOUNT_STATUS_LABELS[ACCOUNT_STATUS.unlisted],
      value: `${summary.unlistedCount} 个`,
      sub: `标价 ${formatPrice(summary.unlistedValue)}`,
    },
    {
      label: ACCOUNT_STATUS_LABELS[ACCOUNT_STATUS.sold],
      value: `${summary.soldCount} 个`,
      sub: `成交额 ${formatPrice(summary.soldRevenue)}`,
    },
    {
      label: "可售预估利润",
      value: formatPrice(summary.availableEstimatedProfit),
      sub: "已上架与已下架账号标价减成本",
    },
  ];

  const barData = data.statusBreakdown.map((row) => ({
    name: row.label,
    totalValue: Number(row.totalValue.toFixed(2)),
    totalCost: Number(row.totalCost.toFixed(2)),
  }));

  const pieData = data.statusBreakdown.map((row, index) => ({
    name: row.label,
    count: row.count,
    fill: STATUS_CHART_COLORS[index % STATUS_CHART_COLORS.length],
  }));

  const totalBreakdownCount = data.statusBreakdown.reduce(
    (acc, item) => acc + item.count,
    0,
  );

  return (
    <>
      <div className="*:data-[slot=card]:from-primary/5 *:data-[slot=card]:to-card dark:*:data-[slot=card]:bg-card grid grid-cols-1 gap-4 *:data-[slot=card]:bg-gradient-to-t *:data-[slot=card]:shadow-xs sm:grid-cols-2 xl:grid-cols-4">
        {primaryCards.map((card) => {
          const Icon = card.icon;
          return (
            <Card key={card.title} className="@container/card">
              <CardHeader>
                <CardDescription className="flex items-center gap-1.5">
                  <Icon className="size-4" />
                  {card.title}
                </CardDescription>
                <CardTitle className="text-2xl font-semibold tabular-nums @[250px]/card:text-3xl">
                  {card.value}
                </CardTitle>
                <CardAction>
                  <Badge variant="outline" className="tabular-nums">
                    {card.badge}
                  </Badge>
                </CardAction>
              </CardHeader>
              <CardFooter className="text-muted-foreground text-xs">
                {card.footer}
              </CardFooter>
            </Card>
          );
        })}
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {secondaryMetrics.map((item) => (
          <Card key={item.label} className="py-4 shadow-none">
            <CardContent className="space-y-1 px-4">
              <div className="text-muted-foreground text-xs">{item.label}</div>
              <div className="text-lg font-semibold tabular-nums">
                {item.value}
              </div>
              <div className="text-muted-foreground text-xs">{item.sub}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-7">
        <Card className="lg:col-span-4">
          <CardHeader>
            <CardTitle>各状态金额与成本对比</CardTitle>
            <CardDescription>
              按账号状态统计当前标价/成交总额与对应成本
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ChartContainer
              config={barChartConfig}
              className="h-[280px] w-full"
            >
              <BarChart
                data={barData}
                margin={{ top: 8, right: 12, left: 4, bottom: 0 }}
              >
                <CartesianGrid vertical={false} />
                <XAxis
                  dataKey="name"
                  tickLine={false}
                  axisLine={false}
                  tickMargin={8}
                />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  width={64}
                  tickFormatter={(value: number) => `¥${value}`}
                />
                <ChartTooltip
                  cursor={false}
                  content={
                    <ChartTooltipContent
                      formatter={(value, name) => (
                        <div className="flex items-center justify-between gap-4">
                          <span className="text-muted-foreground">
                            {name === "totalValue"
                              ? "标价 / 成交额"
                              : "成本总额"}
                          </span>
                          <span className="font-mono font-medium">
                            {formatPrice(Number(value))}
                          </span>
                        </div>
                      )}
                    />
                  }
                />
                <ChartLegend content={<ChartLegendContent />} />
                <Bar
                  dataKey="totalValue"
                  fill="var(--color-totalValue)"
                  radius={[6, 6, 0, 0]}
                />
                <Bar
                  dataKey="totalCost"
                  fill="var(--color-totalCost)"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ChartContainer>
          </CardContent>
        </Card>

        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle>账号状态分布</CardTitle>
            <CardDescription>各状态账号数量占比一览</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col items-center">
            <ChartContainer
              config={pieChartConfig}
              className="mx-auto h-[230px] w-full max-w-[260px]"
            >
              <PieChart>
                <ChartTooltip
                  cursor={false}
                  content={
                    <ChartTooltipContent
                      hideLabel
                      formatter={(value, name) => (
                        <div className="flex items-center justify-between gap-4">
                          <span>{String(name)}</span>
                          <span className="font-mono font-medium">
                            {String(value)} 个
                          </span>
                        </div>
                      )}
                    />
                  }
                />
                <Pie
                  data={pieData}
                  dataKey="count"
                  nameKey="name"
                  innerRadius={58}
                  outerRadius={88}
                  strokeWidth={2}
                >
                  {pieData.map((entry) => (
                    <Cell key={entry.name} fill={entry.fill} />
                  ))}
                  <Label
                    content={({ viewBox }) => {
                      if (viewBox && "cx" in viewBox && "cy" in viewBox) {
                        return (
                          <text
                            x={viewBox.cx}
                            y={viewBox.cy}
                            textAnchor="middle"
                            dominantBaseline="middle"
                          >
                            <tspan
                              x={viewBox.cx}
                              y={viewBox.cy}
                              className="fill-foreground text-2xl font-bold tabular-nums"
                            >
                              {totalBreakdownCount}
                            </tspan>
                            <tspan
                              x={viewBox.cx}
                              y={(viewBox.cy ?? 0) + 20}
                              className="fill-muted-foreground text-xs"
                            >
                              账号总数
                            </tspan>
                          </text>
                        );
                      }
                      return null;
                    }}
                  />
                </Pie>
              </PieChart>
            </ChartContainer>
            <div className="mt-2 flex flex-wrap justify-center gap-3 text-xs">
              {pieData.map((entry) => (
                <div key={entry.name} className="flex items-center gap-1.5">
                  <span
                    className="size-2.5 rounded-xs"
                    style={{ backgroundColor: entry.fill }}
                  />
                  <span className="text-muted-foreground">{entry.name}</span>
                  <span className="font-medium tabular-nums">
                    {entry.count}
                  </span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <AccountListCard
          accounts={data.recentSold}
          description="已售账号按最近更新时间倒序排列。"
          title="最近售出"
        />
        <AccountListCard
          accounts={data.highValueAvailable}
          description="已上架和已下架账号按标价从高到低排列。"
          title="高价未售"
        />
        <AccountListCard
          accounts={data.staleListed}
          description="已上架账号按最近更新时间正序排列。"
          title="长期未更新"
        />
      </div>
    </>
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
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        {accounts.length === 0 ? (
          <div className="text-muted-foreground py-8 text-center text-sm">
            暂无数据
          </div>
        ) : (
          <div className="divide-border divide-y">
            {accounts.map((account) => {
              const isSold = account.status === ACCOUNT_STATUS.sold;
              const href = isSold
                ? `/dashboard/accounts?view=${account.id}`
                : `/dashboard/accounts?edit=${account.id}`;
              return (
                <Link
                  key={account.id}
                  href={href}
                  className="hover:bg-accent/50 -mx-2 flex items-start justify-between gap-3 rounded-lg px-2 py-2.5 transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <Badge
                        variant="secondary"
                        className="font-mono text-[11px]"
                      >
                        {account.serialNumber}
                      </Badge>
                      <AccountStatusBadge status={account.status} />
                    </div>
                    <p className="mt-1 truncate text-sm font-medium">
                      {account.title}
                    </p>
                    <p className="text-muted-foreground mt-0.5 text-xs">
                      更新于 {formatDate(account.updatedAt)}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="font-mono text-sm font-semibold tabular-nums">
                      {formatPrice(
                        isSold
                          ? (account.soldPrice ?? account.price)
                          : account.price,
                      )}
                    </div>
                    <div className="text-muted-foreground mt-0.5 font-mono text-xs tabular-nums">
                      成本 {formatPrice(account.costPrice)}
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function OverviewSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <Card key={index}>
            <CardHeader>
              <Skeleton className="h-4 w-24" />
              <Skeleton className="mt-2 h-8 w-32" />
            </CardHeader>
            <CardFooter>
              <Skeleton className="h-3 w-36" />
            </CardFooter>
          </Card>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-7">
        <Skeleton className="h-[360px] rounded-xl lg:col-span-4" />
        <Skeleton className="h-[360px] rounded-xl lg:col-span-3" />
      </div>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        {Array.from({ length: 3 }).map((_, index) => (
          <Skeleton key={index} className="h-72 rounded-xl" />
        ))}
      </div>
    </div>
  );
}
