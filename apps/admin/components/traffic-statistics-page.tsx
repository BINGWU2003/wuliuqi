"use client";

import type {
  AdminTrafficStatistics,
  TrafficBreakdownRow,
  TrafficGameFilter,
  TrafficRange,
  TrafficTopAccount,
} from "@wuliuqi/types";
import { GAME_KEY } from "@wuliuqi/types";
import { Badge } from "@wuliuqi/ui/components/badge";
import { Button } from "@wuliuqi/ui/components/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@wuliuqi/ui/components/select";
import { Skeleton } from "@wuliuqi/ui/components/skeleton";
import { Spinner } from "@wuliuqi/ui/components/spinner";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@wuliuqi/ui/components/table";
import { toast } from "@wuliuqi/ui/components/sonner";
import {
  Eye,
  Gamepad2,
  Globe2,
  MessageCircle,
  MessagesSquare,
  Monitor,
  MousePointerClick,
  RefreshCw,
  Users,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { StudioStatusBadge } from "@/components/status-badge";
import {
  CopyableText,
  StudioPageHeader,
  StudioSectionPanel,
  StudioSegmentedControl,
} from "@/components/studio-primitives";
import { fetchTrafficStatistics } from "@/lib/client-api";
import { errorMessage } from "@/lib/feedback";
import { formatPrice } from "@/lib/format";

type TrafficMetric = {
  label: string;
  value: string;
  detail: string;
  icon: LucideIcon;
  accent?: "brand" | "default";
};

const rangeOptions: Array<{ label: string; value: TrafficRange }> = [
  { label: "近 7 天", value: "7d" },
  { label: "近 30 天", value: "30d" },
  { label: "近 90 天", value: "90d" },
];

const gameOptions: Array<{ label: string; value: TrafficGameFilter }> = [
  { label: "全部游戏", value: "all" },
  { label: "CODM", value: GAME_KEY.codm },
  { label: "三国杀", value: GAME_KEY.sanguosha },
];

const numberFormatter = new Intl.NumberFormat("zh-CN");
const dateFormatter = new Intl.DateTimeFormat("zh-CN", {
  month: "numeric",
  day: "numeric",
});
const dateTimeFormatter = new Intl.DateTimeFormat("zh-CN", {
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

const tooltipContentStyle = {
  background: "var(--popover)",
  border: "1px solid var(--border)",
  borderRadius: "var(--radius)",
  color: "var(--popover-foreground)",
  fontSize: "12px",
  boxShadow: "0 8px 24px rgba(0, 0, 0, 0.16)",
};

export function TrafficStatisticsPage() {
  const [range, setRange] = useState<TrafficRange>("30d");
  const [gameKey, setGameKey] = useState<TrafficGameFilter>("all");
  const [statistics, setStatistics] = useState<AdminTrafficStatistics | null>(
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
        setStatistics(
          await fetchTrafficStatistics({ range, game_key: gameKey }),
        );
      } catch (loadError) {
        const message = errorMessage(loadError, "加载流量统计失败");
        setError(message);
        toast.error(message);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [gameKey, range],
  );

  useEffect(() => {
    void loadStatistics();
  }, [loadStatistics]);

  return (
    <div className="space-y-4">
      <StudioPageHeader
        actions={
          <>
            <StudioSegmentedControl
              ariaLabel="选择统计时间范围"
              options={rangeOptions}
              value={range}
              onChange={setRange}
            />
            <Select
              value={gameKey}
              onValueChange={(value) => setGameKey(value as TrafficGameFilter)}
            >
              <SelectTrigger className="h-8 w-28 rounded-md bg-card text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {gameOptions.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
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
        description="分析账号详情的访问规模、购买意向与咨询行为，以及用户来源与设备分布"
        title="流量统计"
      />

      {error ? (
        <div className="flex flex-col items-start justify-between gap-3 rounded-md border border-destructive/30 bg-destructive/10 px-4 py-3 text-xs text-destructive sm:flex-row sm:items-center">
          <span>{error}</span>
          <Button
            size="xs"
            type="button"
            variant="outline"
            onClick={() => void loadStatistics(true)}
          >
            重试
          </Button>
        </div>
      ) : null}

      {loading && !statistics ? <TrafficStatisticsSkeleton /> : null}
      {statistics ? <TrafficStatisticsContent statistics={statistics} /> : null}
    </div>
  );
}

function TrafficStatisticsContent({
  statistics,
}: {
  statistics: AdminTrafficStatistics;
}) {
  const metrics: TrafficMetric[] = [
    {
      label: "访问用户（按日）",
      value: formatNumber(statistics.summary.visitors),
      detail: "按日去重后汇总，跨日访问会重复计数",
      icon: Users,
    },
    {
      label: "账号详情浏览量",
      value: formatNumber(statistics.summary.views),
      detail: "账号详情成功加载的累计次数",
      icon: Eye,
      accent: "brand",
    },
    {
      label: "闲鱼购买点击",
      value: formatNumber(statistics.summary.xianyuClicks),
      detail: "账号详情中“闲鱼购买”按钮点击次数",
      icon: MousePointerClick,
    },
    {
      label: "微信咨询点击",
      value: formatNumber(statistics.summary.wechatContactClicks),
      detail: "“联系卖家”中微信联系方式点击次数",
      icon: MessageCircle,
    },
    {
      label: "闲鱼咨询点击",
      value: formatNumber(statistics.summary.xianyuContactClicks),
      detail: "“联系卖家”中闲鱼联系方式点击次数",
      icon: MessagesSquare,
    },
  ];

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {metrics.map((metric) => (
          <TrafficMetricCard key={metric.label} metric={metric} />
        ))}
      </div>

      <TrafficTrendChart statistics={statistics} />

      <div className="grid gap-3 md:grid-cols-3">
        <TrafficBreakdownCard
          icon={Gamepad2}
          kind="game"
          rows={statistics.gameBreakdown}
          title="游戏访问分布"
        />
        <TrafficBreakdownCard
          icon={Globe2}
          kind="referrer"
          rows={statistics.breakdowns.referrers}
          title="访问来源"
        />
        <TrafficBreakdownCard
          icon={Monitor}
          kind="device"
          rows={statistics.breakdowns.devices}
          title="访问设备"
        />
      </div>

      <TopAccountsCard accounts={statistics.topAccounts} />

      <p className="text-right font-mono text-[11px] tabular-nums text-muted-foreground">
        统计生成于 {formatDateTime(statistics.generatedAt)}
      </p>
    </div>
  );
}

function TrafficMetricCard({ metric }: { metric: TrafficMetric }) {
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
            ? "mt-2 font-mono text-2xl font-medium tracking-tight tabular-nums text-brand-accent"
            : "mt-2 font-mono text-2xl font-medium tracking-tight tabular-nums text-foreground"
        }
      >
        {metric.value}
      </div>
      <div className="mt-1 text-[11px] leading-4 text-muted-foreground">
        {metric.detail}
      </div>
    </div>
  );
}

function TrafficTrendChart({
  statistics,
}: {
  statistics: AdminTrafficStatistics;
}) {
  return (
    <StudioSectionPanel
      description="按日对比详情浏览、访问用户以及购买与咨询互动趋势"
      title="访问与互动趋势"
    >
      {statistics.trend.length > 0 ? (
        <div className="h-72 w-full">
          <ResponsiveContainer height="100%" width="100%">
            <LineChart
              accessibilityLayer
              data={statistics.trend}
              margin={{ bottom: 0, left: -20, right: 8, top: 8 }}
            >
              <CartesianGrid
                stroke="var(--chart-grid)"
                strokeDasharray="3 3"
                vertical={false}
              />
              <XAxis
                axisLine={{ stroke: "var(--border)" }}
                dataKey="date"
                tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                tickFormatter={formatChartDate}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
                axisLine={false}
                tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                tickLine={false}
              />
              <Tooltip
                contentStyle={tooltipContentStyle}
                itemStyle={{ fontFamily: "var(--font-mono)", fontSize: "12px" }}
                labelFormatter={(value) =>
                  formatChartDate(String(value ?? ""))
                }
                labelStyle={{
                  color: "var(--muted-foreground)",
                  fontSize: "11px",
                  marginBottom: "4px",
                }}
              />
              <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }} />
              <Line
                activeDot={{ r: 4 }}
                dataKey="views"
                dot={false}
                name="详情浏览"
                stroke="var(--chart-1)"
                strokeWidth={2}
                type="monotone"
              />
              <Line
                activeDot={{ r: 4 }}
                dataKey="visitors"
                dot={false}
                name="访问用户（按日）"
                stroke="var(--chart-2)"
                strokeWidth={2}
                type="monotone"
              />
              <Line
                activeDot={{ r: 4 }}
                dataKey="xianyuClicks"
                dot={false}
                name="闲鱼购买"
                stroke="var(--chart-3)"
                strokeWidth={2}
                type="monotone"
              />
              <Line
                activeDot={{ r: 4 }}
                dataKey="contactClicks"
                dot={false}
                name="咨询点击"
                stroke="var(--chart-4)"
                strokeWidth={2}
                type="monotone"
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <EmptyState text="当前筛选范围内暂无流量趋势" />
      )}
    </StudioSectionPanel>
  );
}

function TrafficBreakdownCard({
  icon: Icon,
  kind,
  rows,
  title,
}: {
  icon: LucideIcon;
  kind: "device" | "game" | "referrer";
  rows: TrafficBreakdownRow[];
  title: string;
}) {
  const maxValue = Math.max(...rows.map((row) => row.value), 0);

  return (
    <StudioSectionPanel
      bodyClassName="space-y-3"
      title={
        <span className="flex items-center gap-2">
          <Icon className="size-4 text-muted-foreground" />
          <span>{title}</span>
        </span>
      }
    >
      {rows.length > 0 ? (
        rows.map((row) => (
          <div className="space-y-1.5" key={row.key}>
            <div className="flex items-center justify-between gap-3 text-xs">
              <span className="truncate text-foreground" title={row.label}>
                {formatBreakdownLabel(kind, row.label)}
              </span>
              <span className="shrink-0 font-mono tabular-nums text-muted-foreground">
                {formatNumber(row.value)}
              </span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-surface-subtle">
              <div
                className="h-full rounded-full bg-brand-accent transition-[width] duration-300"
                style={{
                  width: `${maxValue > 0 ? Math.max(3, (row.value / maxValue) * 100) : 0}%`,
                }}
              />
            </div>
          </div>
        ))
      ) : (
        <EmptyState text="暂无数据" />
      )}
    </StudioSectionPanel>
  );
}

function TopAccountsCard({ accounts }: { accounts: TrafficTopAccount[] }) {
  return (
    <StudioSectionPanel
      bodyClassName="p-0"
      description="按账号详情浏览量降序排列，重点关注“有浏览、无互动”的账号"
      title="账号关注度排行"
    >
      {accounts.length > 0 ? (
        <>
          <div className="studio-scrollbar hidden overflow-x-auto md:block">
            <Table className="min-w-[960px]">
              <TableHeader>
                <TableRow className="bg-surface-subtle hover:bg-surface-subtle">
                  <TableHead className="h-9 text-[11px] font-medium normal-case">
                    账号
                  </TableHead>
                  <TableHead className="h-9 text-[11px] font-medium normal-case">
                    游戏
                  </TableHead>
                  <TableHead className="h-9 text-right text-[11px] font-medium normal-case">
                    价格
                  </TableHead>
                  <TableHead className="h-9 text-right text-[11px] font-medium normal-case">
                    访问用户
                  </TableHead>
                  <TableHead className="h-9 text-right text-[11px] font-medium normal-case">
                    浏览量
                  </TableHead>
                  <TableHead className="h-9 text-right text-[11px] font-medium normal-case">
                    闲鱼购买
                  </TableHead>
                  <TableHead className="h-9 text-right text-[11px] font-medium normal-case">
                    咨询点击
                  </TableHead>
                  <TableHead className="h-9 text-[11px] font-medium normal-case">
                    状态
                  </TableHead>
                  <TableHead className="h-9 text-right text-[11px] font-medium normal-case">
                    操作
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {accounts.map((account) => (
                  <TableRow
                    className="hover:bg-surface-hover/70"
                    key={account.accountKey}
                  >
                    <TableCell className="py-2">
                      <div className="max-w-72">
                        <CopyableText
                          className="text-[11px] text-muted-foreground"
                          label="序列号"
                          value={account.serialNumber}
                        />
                        <div className="mt-0.5 truncate text-[13px] font-medium text-foreground">
                          {account.title}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="py-2">
                      <GameBadge gameKey={account.gameKey} />
                    </TableCell>
                    <TableCell className="py-2 text-right font-mono text-xs tabular-nums text-price">
                      {formatPrice(account.price)}
                    </TableCell>
                    <TableCell className="py-2 text-right font-mono text-xs tabular-nums">
                      {formatNumber(account.visitors)}
                    </TableCell>
                    <TableCell className="py-2 text-right font-mono text-xs font-medium tabular-nums text-foreground">
                      {formatNumber(account.views)}
                    </TableCell>
                    <TableCell className="py-2 text-right font-mono text-xs tabular-nums">
                      {formatNumber(account.xianyuClicks)}
                    </TableCell>
                    <TableCell className="py-2 text-right font-mono text-xs tabular-nums">
                      {formatNumber(account.contactClicks)}
                    </TableCell>
                    <TableCell className="py-2">
                      <AccountAttention account={account} />
                    </TableCell>
                    <TableCell className="py-2 text-right">
                      <AccountLink account={account} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <div className="divide-y divide-border md:hidden">
            {accounts.map((account) => (
              <div className="p-3" key={account.accountKey}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <CopyableText
                      className="text-[11px] text-muted-foreground"
                      label="序列号"
                      value={account.serialNumber}
                    />
                    <div className="mt-0.5 truncate text-sm font-medium text-foreground">
                      {account.title}
                    </div>
                  </div>
                  <GameBadge gameKey={account.gameKey} />
                </div>
                <div className="mt-2.5 grid grid-cols-2 gap-2 text-xs">
                  <MobileMetric
                    label="访问用户（按日）"
                    value={account.visitors}
                  />
                  <MobileMetric label="详情浏览量" value={account.views} />
                  <MobileMetric
                    label="闲鱼购买"
                    value={account.xianyuClicks}
                  />
                  <MobileMetric
                    label="咨询点击"
                    value={account.contactClicks}
                  />
                </div>
                <div className="mt-2.5 flex items-center justify-between gap-3 border-t border-border/70 pt-2.5">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-medium tabular-nums text-price">
                      {formatPrice(account.price)}
                    </span>
                    <AccountAttention account={account} />
                  </div>
                  <AccountLink account={account} />
                </div>
              </div>
            ))}
          </div>
        </>
      ) : (
        <EmptyState text="当前筛选范围内暂无账号详情数据" />
      )}
    </StudioSectionPanel>
  );
}

function AccountLink({ account }: { account: TrafficTopAccount }) {
  return (
    <Link
      className="text-xs font-medium text-brand-accent hover:underline"
      href={`/accounts/${account.accountId}/edit?game_key=${account.gameKey}&mode=view`}
      scroll={false}
    >
      查看
    </Link>
  );
}

function AccountAttention({ account }: { account: TrafficTopAccount }) {
  const hasAction = account.xianyuClicks + account.contactClicks > 0;

  return (
    <StudioStatusBadge tone={hasAction ? "emerald" : "amber"}>
      {hasAction ? "已有互动" : "有浏览，无互动"}
    </StudioStatusBadge>
  );
}

function GameBadge({ gameKey }: { gameKey: TrafficTopAccount["gameKey"] }) {
  return (
    <Badge
      className="shrink-0 rounded-sm border-border bg-surface-subtle font-mono text-[11px] font-normal text-muted-foreground"
      variant="outline"
    >
      {gameKey === GAME_KEY.sanguosha ? "三国杀" : "CODM"}
    </Badge>
  );
}

function MobileMetric({
  label,
  value,
}: {
  label: string;
  value: number | string;
}) {
  return (
    <div className="rounded-sm border border-border bg-surface-subtle/50 p-2">
      <div className="text-[11px] text-muted-foreground">{label}</div>
      <div className="mt-0.5 font-mono text-xs font-medium tabular-nums text-foreground">
        {typeof value === "number" ? formatNumber(value) : value}
      </div>
    </div>
  );
}

function EmptyState({ text }: { text: string }) {
  return (
    <div className="grid min-h-28 place-items-center text-xs text-muted-foreground">
      {text}
    </div>
  );
}

function TrafficStatisticsSkeleton() {
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {Array.from({ length: 5 }).map((_, index) => (
          <Skeleton className="h-24" key={index} />
        ))}
      </div>
      <Skeleton className="h-80" />
      <div className="grid gap-3 md:grid-cols-3">
        {Array.from({ length: 3 }).map((_, index) => (
          <Skeleton className="h-56" key={index} />
        ))}
      </div>
      <Skeleton className="h-72" />
    </div>
  );
}

function formatNumber(value: number) {
  return numberFormatter.format(value);
}

function formatChartDate(value: string | number) {
  const date = new Date(String(value));
  return Number.isNaN(date.getTime())
    ? String(value)
    : dateFormatter.format(date);
}

function formatDateTime(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : dateTimeFormatter.format(date);
}

function formatBreakdownLabel(
  kind: "device" | "game" | "referrer",
  label: string,
) {
  if (kind === "referrer" && (label === "$direct" || label === "direct")) {
    return "直接访问（书签或手动输入）";
  }

  if (kind === "device") {
    return (
      {
        Desktop: "电脑",
        Mobile: "手机",
        Tablet: "平板",
      }[label] ?? label
    );
  }

  return label;
}
