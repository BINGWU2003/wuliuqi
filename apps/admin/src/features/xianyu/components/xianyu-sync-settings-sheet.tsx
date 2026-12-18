"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { syncDashboard } from "@wuliuqi/domain";
import { useEffect } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { HelpTooltip } from "@/components/help-tooltip";
import { Icons } from "@/components/icons";
import { EnabledStatusBadge } from "@/components/status-badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { FieldGroup } from "@/components/ui/field";
import { LoadingButton } from "@/components/ui/loading-button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { XIANYU_SYNC_ENDPOINT } from "@/features/xianyu/constants";
import { requestJson } from "@/lib/client-api";
import { errorMessage } from "@/lib/feedback";
import { ValidatedForm } from "@/components/forms/validation";
import { useAppForm } from "@/lib/form";

type SyncData = Awaited<ReturnType<typeof syncDashboard>>;

const syncSettingsSchema = z.object({
  enabled: z.boolean(),
  push: z.boolean(),
  incremental: z.boolean(),
  full: z.boolean(),
  ai: z.boolean(),
  autoShowInShop: z.boolean(),
  minutes: z
    .number({ error: "请输入增量间隔" })
    .int("增量间隔需为整数")
    .min(1, "最小 1 分钟")
    .max(1440, "最大 1440 分钟"),
  retries: z
    .number({ error: "请输入最大重试次数" })
    .int("重试次数需为整数")
    .min(0, "不能小于 0")
    .max(3, "最大 3 次"),
});

export function XianyuSyncSettingsSheet({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const queryClient = useQueryClient();

  const syncQuery = useQuery({
    queryKey: ["xianyu", "sync"],
    queryFn: () => requestJson<SyncData>(XIANYU_SYNC_ENDPOINT),
    enabled: open,
  });

  const actionMutation = useMutation({
    mutationFn: (body: object) =>
      requestJson<SyncData>(XIANYU_SYNC_ENDPOINT, {
        method: "POST",
        body: JSON.stringify(body),
      }),
    onSuccess: (nextData, variables) => {
      queryClient.setQueryData(["xianyu", "sync"], nextData);
      void queryClient.invalidateQueries({ queryKey: ["xianyu"] });
      const action = (variables as { action?: string }).action;
      toast.success(
        action === "settings"
          ? "同步策略已保存"
          : "已触发扫描任务，请核对同步日志",
      );
    },
    onError: (err, body) => {
      if ("action" in body && body.action === "scan")
        toast.error(errorMessage(err, "同步操作失败"));
    },
  });

  const form = useAppForm({
    defaultValues: {
      enabled: false,
      push: false,
      incremental: false,
      full: false,
      ai: false,
      autoShowInShop: false,
      minutes: 5 as number | undefined,
      retries: 3 as number | undefined,
    },
    validators: { onChange: syncSettingsSchema },
    onSubmit: async ({ value }) => {
      await actionMutation.mutateAsync({
        action: "settings",
        options: {
          enabled: value.enabled,
          push: value.push,
          incremental: value.incremental,
          full: value.full,
          ai: value.ai,
          autoShowInShop: value.ai && value.autoShowInShop,
          minutes: value.minutes ?? 5,
          retries: value.retries ?? 3,
        },
      });
    },
  });

  const data = syncQuery.data;

  useEffect(() => {
    if (!data?.options) return;
    form.reset({
      enabled: data.options.enabled,
      push: data.options.push,
      incremental: data.options.incremental,
      full: data.options.full,
      ai: data.options.ai,
      autoShowInShop: data.options.autoShowInShop,
      minutes: data.options.minutes,
      retries: data.options.retries,
    });
  }, [data?.options, form]);

  const busy = actionMutation.isPending || syncQuery.isFetching;
  const activeScan = actionMutation.isPending
    ? (actionMutation.variables as { manual?: string } | undefined)?.manual
    : undefined;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-lg">
        <SheetHeader className="border-border border-b px-6 py-4">
          <div className="flex items-center gap-2">
            <SheetTitle>闲鱼同步设置</SheetTitle>
            {data ? (
              <EnabledStatusBadge
                enabled={data.options.enabled}
                enabledLabel="已开启"
                disabledLabel="已暂停"
              />
            ) : null}
          </div>
          <SheetDescription className="sr-only">
            配置自动推送、定时增量/全量扫描、AI 属性识别与手动触发调度。
          </SheetDescription>
        </SheetHeader>

        <ValidatedForm
          form={form}
          id="xianyu-sync-settings-form"
          className="flex-1 space-y-5 overflow-y-auto px-6 py-5"
        >
          {syncQuery.isLoading && !data ? (
            <div
              role="status"
              aria-label="同步设置加载中"
              className="space-y-4"
            >
              <Skeleton className="h-20 w-full rounded-lg" />
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="space-y-2">
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="h-9 w-full" />
                </div>
              ))}
            </div>
          ) : syncQuery.isError && !data ? (
            <Alert variant="destructive">
              <Icons.alertCircle className="size-4" />
              <AlertDescription>
                {errorMessage(syncQuery.error, "加载同步设置失败")}
              </AlertDescription>
            </Alert>
          ) : data ? (
            <>
              <Card className="bg-muted/30 py-0 shadow-none">
                <CardContent className="space-y-3 p-4 text-xs">
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <div className="text-muted-foreground">待处理队列</div>
                      <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums">
                        {data.queued}
                      </div>
                    </div>
                    <div>
                      <div className="text-muted-foreground">最近增量扫描</div>
                      <div className="mt-0.5 font-medium">
                        {data.cursor
                          ? new Date(data.cursor * 1000).toLocaleString()
                          : "暂无"}
                      </div>
                    </div>
                    <div>
                      <div className="text-muted-foreground">最近全量核对</div>
                      <div className="mt-0.5 font-medium">
                        {data.fullDay || "暂无"}
                      </div>
                    </div>
                  </div>
                  <div className="border-border flex flex-wrap items-center gap-2 border-t pt-3">
                    <LoadingButton
                      type="button"
                      size="sm"
                      variant="outline"
                      loading={activeScan === "incremental"}
                      loadingLabel="增量扫描中…"
                      disabled={busy}
                      onClick={() =>
                        actionMutation.mutate({
                          action: "scan",
                          manual: "incremental",
                        })
                      }
                    >
                      <Icons.refresh className="size-3.5" />
                      立即增量扫描
                    </LoadingButton>
                    <LoadingButton
                      type="button"
                      size="sm"
                      variant="outline"
                      loading={activeScan === "full"}
                      loadingLabel="全量核对中…"
                      disabled={busy}
                      onClick={() =>
                        actionMutation.mutate({
                          action: "scan",
                          manual: "full",
                        })
                      }
                    >
                      <Icons.checks className="size-3.5" />
                      立即全量核对
                    </LoadingButton>
                    <HelpTooltip label="手动扫描">
                      扫描分批执行，剩余任务由定时调度继续处理。若有同类扫描任务失败，请先在同步日志中重试。
                    </HelpTooltip>
                  </div>
                </CardContent>
              </Card>

              <FieldGroup className="gap-4">
                <form.AppField name="enabled">
                  {(field) => (
                    <field.SwitchField
                      label="同步总开关"
                      help="关闭后暂停定时扫描和自动执行，收到的推送消息仍会记录入库。"
                      disabled={busy}
                    />
                  )}
                </form.AppField>

                <div className="border-border space-y-3 rounded-lg border p-3.5">
                  <div className="text-xs font-medium">同步功能</div>
                  <div className="grid grid-cols-2 gap-3">
                    <form.AppField name="push">
                      {(field) => (
                        <field.CheckboxField
                          label="消息推送"
                          help="收到闲鱼推送后，自动同步对应商品。关闭后仍会记录消息，但暂停处理推送任务。"
                          disabled={busy}
                        />
                      )}
                    </form.AppField>
                    <form.AppField name="incremental">
                      {(field) => (
                        <field.CheckboxField
                          label="增量扫描"
                          help="按设定间隔扫描上次增量扫描以来有更新的商品。首次扫描覆盖最近一个间隔。"
                          disabled={busy}
                        />
                      )}
                    </form.AppField>
                    <form.AppField name="full">
                      {(field) => (
                        <field.CheckboxField
                          label="全量核对"
                          help="按北京时间每天自动核对一次店铺和全部商品，不受增量间隔限制。"
                          disabled={busy}
                        />
                      )}
                    </form.AppField>
                    <form.AppField name="ai">
                      {(field) => (
                        <field.CheckboxField
                          label="新商品 AI 属性提取"
                          help="首次同步未被忽略的在售商品时，AI 会根据标题和描述提取游戏属性。"
                          disabled={busy}
                        />
                      )}
                    </form.AppField>
                  </div>
                  <div className="border-border border-t pt-3">
                    <form.Subscribe selector={(s) => s.values.ai}>
                      {(aiEnabled) => (
                        <form.AppField name="autoShowInShop">
                          {(field) => (
                            <field.SwitchField
                              label="提取后自动上架"
                              help="需先开启新商品 AI 属性提取。新在售商品提取出至少 1 项游戏属性后，会自动在前台展示并分配序列号。未提取到属性的商品会跳过。"
                              disabled={busy || !aiEnabled}
                            />
                          )}
                        </form.AppField>
                      )}
                    </form.Subscribe>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <form.AppField name="minutes">
                    {(field) => (
                      <field.TextField
                        label="增量间隔（分钟）"
                        required
                        type="number"
                        min={1}
                        max={1440}
                        disabled={busy}
                      />
                    )}
                  </form.AppField>
                  <form.AppField name="retries">
                    {(field) => (
                      <field.TextField
                        label="最大重试次数"
                        help="同步任务失败后最多自动重试 3 次。设为 0 时不自动重试，仍可在同步日志中手动重试。"
                        required
                        type="number"
                        min={0}
                        max={3}
                        disabled={busy}
                      />
                    )}
                  </form.AppField>
                </div>
              </FieldGroup>
            </>
          ) : null}
        </ValidatedForm>

        <SheetFooter className="border-border flex-row justify-end gap-2 border-t px-6 py-4">
          <Button
            type="button"
            variant="outline"
            disabled={actionMutation.isPending}
            onClick={() => onOpenChange(false)}
          >
            关闭
          </Button>
          <form.AppForm>
            <form.SubmitButton
              form="xianyu-sync-settings-form"
              disabled={!data || busy}
            >
              保存设置
            </form.SubmitButton>
          </form.AppForm>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
