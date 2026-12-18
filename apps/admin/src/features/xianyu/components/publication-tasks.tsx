"use client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { listPublications } from "@wuliuqi/domain";
import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Icons } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { requestJson } from "@/lib/client-api";
import { errorMessage } from "@/lib/feedback";
import { cn } from "@/lib/utils";
const progressLabels: Record<string, string> = {
  queued: "等待提交",
  running: "处理中",
  creating: "正在创建",
  pending: "等待平台确认",
  confirmed: "已确认",
  failed: "失败",
  conflict: "待核对",
  unknown: "创建结果未知",
};

const endpoint = "/api/xianyu";
export function PublicationTasks() {
  const client = useQueryClient();
  const [busy, setBusy] = useState(false);
  const { data, error, isLoading, isFetching } = useQuery({
    queryKey: ["xianyu", "publications"],
    queryFn: () =>
      requestJson<{
        view: "publications";
        result: {
          enabled: boolean;
          list: Awaited<ReturnType<typeof listPublications>>;
        };
      }>(endpoint + "?view=publications"),
  });
  const change = () => void client.invalidateQueries({ queryKey: ["xianyu"] });
  async function run(fn: () => Promise<void>) {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      toast.error(errorMessage(e, "任务操作失败"));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      {error && (
        <p role="alert" className="text-destructive text-sm">
          加载发布任务失败
        </p>
      )}
      {isLoading && !data ? (
        <div role="status" aria-label="发布任务加载中" className="space-y-3">
          <Skeleton className="h-4 w-52" />
          {Array.from({ length: 2 }).map((_, index) => (
            <Card key={index} className="py-0 shadow-none">
              <CardContent className="flex flex-wrap items-center gap-3 p-4">
                <Skeleton className="h-4 w-20" />
                <Skeleton className="h-5 w-20 rounded-full" />
                <Skeleton className="h-5 w-16 rounded-full" />
                <Skeleton className="h-4 flex-1" />
                <Skeleton className="h-8 w-20 rounded-md" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : data?.view === "publications" ? (
        <div
          aria-busy={isFetching || undefined}
          className={cn(
            "space-y-3 transition-opacity",
            isFetching && "opacity-60 delay-150",
          )}
        >
          <p className="text-muted-foreground text-sm">
            {data.result.enabled ? "已启用闲鱼写入" : "闲鱼写入未启用"} · 最近
            100 个待处理任务
          </p>
          {data.result.list.map((row) => (
            <Card key={row.id} className="py-0 shadow-none">
              <CardContent className="flex flex-wrap items-center gap-3 p-4 text-sm">
                <Link
                  className="text-primary font-mono font-medium underline underline-offset-4"
                  href={`/dashboard/accounts?edit=${row.id}`}
                >
                  {row.serial}
                </Link>
                <Badge variant="outline">
                  {row.target === 1 ? "上架及更新" : "停止销售"}
                </Badge>
                <Badge
                  variant={
                    row.state === "failed" || row.state === "unknown"
                      ? "destructive"
                      : "secondary"
                  }
                >
                  {progressLabels[row.state] ?? row.state}
                </Badge>
                {row.productId ? (
                  <span className="text-muted-foreground font-mono text-xs">
                    管家 {row.productId}
                  </span>
                ) : null}
                <span className="text-muted-foreground flex-1 text-xs">
                  {row.message}
                </span>

                {(row.state === "unknown" ||
                  (row.stale &&
                    ["creating", "pending", "running"].includes(
                      row.state,
                    ))) && (
                  <form
                    className="flex w-full flex-wrap items-center gap-2 pt-2"
                    onSubmit={(event) => {
                      event.preventDefault();
                      const productId =
                        new FormData(event.currentTarget).get("productId") ||
                        undefined;
                      void run(async () => {
                        await requestJson(endpoint, {
                          method: "POST",
                          body: JSON.stringify({
                            action: "recover",
                            accountId: row.id,
                            version: row.version,
                            productId,
                          }),
                        });
                        toast.success("任务已恢复，请核对后重新提交");
                        change();
                      });
                    }}
                  >
                    {!row.productId && row.state !== "running" ? (
                      <Input
                        aria-label="已核实的管家商品 ID"
                        className="w-56"
                        name="productId"
                        required
                        pattern="[1-9][0-9]{0,18}"
                        placeholder="已核实的管家商品 ID"
                      />
                    ) : null}
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={busy || !data.result.enabled}
                    >
                      恢复任务
                    </Button>
                    <span className="text-muted-foreground text-xs">
                      仅恢复为待提交，不自动重发
                    </span>
                  </form>
                )}

                {["queued", "failed", "pending"].includes(row.state) ? (
                  <Button
                    size="sm"
                    disabled={busy || !data.result.enabled}
                    variant="outline"
                    onClick={() =>
                      void run(async () => {
                        await requestJson(endpoint, {
                          method: "POST",
                          body: JSON.stringify({
                            action: "publication",
                            mode: row.state === "pending" ? "check" : "retry",
                            accountId: row.id,
                            version: row.version,
                          }),
                        });
                        change();
                      })
                    }
                  >
                    {row.state === "pending" ? "核对结果" : "重新提交"}
                  </Button>
                ) : null}
              </CardContent>
            </Card>
          ))}
          {data.result.list.length === 0 ? (
            <Empty className="border">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <Icons.checks />
                </EmptyMedia>
                <EmptyTitle>暂无待处理任务</EmptyTitle>
                <EmptyDescription>
                  当前没有等待重试或平台确认的闲鱼发布任务。
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
