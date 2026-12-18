"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { Icons } from "@/components/icons";
import PageContainer from "@/components/layout/page-container";
import { StatusBadge } from "@/components/status-badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { LoadingButton } from "@/components/ui/loading-button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  fetchLocalShops,
  refreshShops,
  saveShopTemplate,
  triggerManualSync,
  type LocalShopItem,
} from "@/lib/client-api";
import { errorMessage } from "@/lib/feedback";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { XianyuSyncSettingsSheet } from "./xianyu-sync-settings-sheet";

export function XianyuShopsView() {
  const queryClient = useQueryClient();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [templateTarget, setTemplateTarget] = useState<LocalShopItem | null>(
    null,
  );
  const [templateProductId, setTemplateProductId] = useState("");

  const shopsQuery = useQuery({
    queryKey: ["xianyu", "shops"],
    queryFn: fetchLocalShops,
  });

  const refreshMutation = useMutation({
    mutationFn: refreshShops,
    onSuccess: (res) => {
      queryClient.setQueryData(["xianyu", "shops"], res);
      void queryClient.invalidateQueries({ queryKey: ["xianyu", "options"] });
      toast.success(`已刷新 ${res.shops.length} 家授权闲鱼店铺`);
    },
    onError: (err) => toast.error(errorMessage(err, "刷新店铺授权失败")),
  });

  const fullSyncMutation = useMutation({
    mutationFn: () => triggerManualSync("full"),
    onSuccess: () => {
      toast.success("已触发全量商品同步，请前往商品管理或同步日志查看");
      void queryClient.invalidateQueries({ queryKey: ["accounts"] });
      void queryClient.invalidateQueries({ queryKey: ["xianyu"] });
    },
    onError: (err) => toast.error(errorMessage(err, "全量同步失败")),
  });

  const templateMutation = useMutation({
    mutationFn: ({
      productId,
      shopId,
    }: {
      productId: string;
      shopId: string;
    }) => saveShopTemplate(productId, shopId),
    onSuccess: () => {
      toast.success("店铺发布模板已保存，新建商品可直接复用");
      setTemplateTarget(null);
      setTemplateProductId("");
      void queryClient.invalidateQueries({ queryKey: ["xianyu"] });
    },
    onError: (err) => toast.error(errorMessage(err, "保存发布模板失败")),
  });

  const shops = shopsQuery.data?.shops ?? [];

  return (
    <PageContainer
      pageTitle="店铺管理"
      pageDescription="管理已授权的闲鱼店铺与各店建品发布模板。发布模板可从任意同类商品提取类目、属性、运费、成色与发货地区。"
      pageHeaderAction={
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={() => setSettingsOpen(true)}>
            <Icons.settings className="size-4" />
            同步策略
          </Button>
          <LoadingButton
            variant="outline"
            loading={fullSyncMutation.isPending}
            loadingLabel="同步中…"
            onClick={() => fullSyncMutation.mutate()}
          >
            <Icons.checks className="size-4" />
            全量拉取商品
          </LoadingButton>
          <LoadingButton
            loading={refreshMutation.isPending}
            loadingLabel="刷新中…"
            onClick={() => refreshMutation.mutate()}
          >
            <Icons.refresh className="size-4" />
            刷新授权店铺
          </LoadingButton>
        </div>
      }
    >
      <div className="space-y-4">
        {shopsQuery.isError ? (
          <Alert variant="destructive">
            <Icons.alertCircle className="size-4" />
            <AlertDescription>
              {errorMessage(shopsQuery.error, "加载店铺列表失败")}
            </AlertDescription>
          </Alert>
        ) : null}

        {shopsQuery.isLoading ? (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Card key={i} className="shadow-none">
                <CardHeader>
                  <Skeleton className="h-5 w-36" />
                  <Skeleton className="h-3.5 w-24" />
                </CardHeader>
                <CardContent className="space-y-2">
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-8 w-full" />
                </CardContent>
              </Card>
            ))}
          </div>
        ) : shops.length === 0 ? (
          <Empty className="border py-14">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Icons.store />
              </EmptyMedia>
              <EmptyTitle>尚未拉取闲鱼授权店铺</EmptyTitle>
              <EmptyDescription>
                点击「刷新授权店铺」从闲管家开放平台同步当前已授权的闲鱼店铺列表。
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <LoadingButton
                loading={refreshMutation.isPending}
                onClick={() => refreshMutation.mutate()}
              >
                <Icons.refresh className="size-4" />
                立即刷新授权店铺
              </LoadingButton>
            </EmptyContent>
          </Empty>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {shops.map((shop) => (
              <Card key={shop.id} className="shadow-none">
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <CardTitle className="truncate text-base">
                        {shop.name}
                      </CardTitle>
                      <CardDescription className="mt-0.5 font-mono text-xs">
                        @{shop.username} · 授权 {shop.id}
                      </CardDescription>
                    </div>
                    <StatusBadge tone={shop.valid ? "success" : "danger"}>
                      {shop.valid ? "授权有效" : "授权失效"}
                    </StatusBadge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4 text-xs">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="border-border rounded-lg border p-2.5">
                      <div className="text-muted-foreground">已同步商品</div>
                      <div className="mt-1 font-mono text-base font-semibold tabular-nums">
                        {shop.productCount}
                      </div>
                    </div>
                    <div className="border-border rounded-lg border p-2.5">
                      <div className="text-muted-foreground">发布模板</div>
                      <div className="mt-1 font-mono text-xs font-medium">
                        {shop.templateProductId ? (
                          <span className="text-foreground">
                            #{shop.templateProductId}
                          </span>
                        ) : (
                          <span className="text-destructive">未配置</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="text-muted-foreground">
                    最近更新：{formatDate(shop.updatedAt)}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Link
                      href={`/dashboard/accounts?shopId=${shop.id}`}
                      className={cn(
                        buttonVariants({ variant: "outline", size: "sm" }),
                        "flex-1",
                      )}
                    >
                      查看本店商品
                    </Link>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={!shop.valid}
                      onClick={() => {
                        setTemplateTarget(shop);
                        setTemplateProductId(shop.templateProductId ?? "");
                      }}
                    >
                      配置模板
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>

      <Dialog
        open={Boolean(templateTarget)}
        onOpenChange={(open) => (!open ? setTemplateTarget(null) : undefined)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>配置「{templateTarget?.name}」发布模板</DialogTitle>
            <DialogDescription>
              输入该店铺内任意一个核对过的闲管家商品编号（product_id），系统将提取其类目、属性、运费、成色和发货地区作为新建商品模板。你也可以直接在商品列表的更多操作中一键设为模板。
            </DialogDescription>
          </DialogHeader>
          <div className="py-2">
            <Input
              value={templateProductId}
              placeholder="例如：1234567890"
              onChange={(e) => setTemplateProductId(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setTemplateTarget(null)}>
              取消
            </Button>
            <LoadingButton
              loading={templateMutation.isPending}
              loadingLabel="提取中…"
              onClick={() => {
                if (!templateTarget) return;
                const pid = templateProductId.trim();
                if (!/^[1-9]\d{0,18}$/.test(pid)) {
                  toast.error("请输入有效的数字管家商品编号");
                  return;
                }
                templateMutation.mutate({
                  productId: pid,
                  shopId: templateTarget.id,
                });
              }}
            >
              提取并保存模板
            </LoadingButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <XianyuSyncSettingsSheet
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
      />
    </PageContainer>
  );
}
