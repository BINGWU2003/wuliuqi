"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { syncDashboard } from "@wuliuqi/domain";
import { useEffect } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { Icons } from "@/components/icons";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FieldGroup, FieldLegend, FieldSet } from "@/components/ui/field";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import {
  formatSyncCursor,
  XIANYU_SYNC_ENDPOINT,
} from "@/features/xianyu/constants";
import { requestJson } from "@/lib/client-api";
import { errorMessage } from "@/lib/feedback";
import { ValidatedForm } from "@/components/forms/validation";
import { useAppForm } from "@/lib/form";
import { formatDisplayValue } from "@/lib/format";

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

  const saveMutation = useMutation({
    mutationFn: (options: SyncData["options"]) =>
      requestJson<SyncData>(XIANYU_SYNC_ENDPOINT, {
        method: "POST",
        body: JSON.stringify({ action: "settings", options }),
      }),
    onSuccess: (nextData) => {
      queryClient.setQueryData(["xianyu", "sync"], nextData);
      void queryClient.invalidateQueries({ queryKey: ["xianyu"] });
      toast.success("同步设置已保存");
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
      await saveMutation.mutateAsync({
        ...value,
        autoShowInShop: value.ai && value.autoShowInShop,
        minutes: value.minutes ?? 5,
        retries: value.retries ?? 3,
      });
    },
  });

  const data = syncQuery.data;

  useEffect(() => {
    if (!open || !data?.options) return;
    form.reset({
      ...data.options,
      autoShowInShop: data.options.ai && data.options.autoShowInShop,
    });
  }, [open, data?.options, form]);

  const busy = saveMutation.isPending || syncQuery.isFetching;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex flex-col gap-0 p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-lg">
        <SheetHeader className="border-b px-4 py-4 sm:px-6">
          <SheetTitle>同步设置</SheetTitle>
          <SheetDescription className="sr-only">
            设置闲鱼商品同步方式、AI 属性提取、商城展示和失败重试次数。
          </SheetDescription>
        </SheetHeader>

        <ValidatedForm
          form={form}
          id="xianyu-sync-settings-form"
          className="min-h-0 flex-1 space-y-6 overflow-y-auto px-4 py-5 sm:px-6 [&_[data-slot=field-description]]:text-xs"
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
              <FieldSet>
                <FieldLegend className="mb-3 flex items-center gap-2 text-sm font-semibold">
                  <Icons.refresh
                    className="text-muted-foreground size-4"
                    aria-hidden
                  />
                  自动同步
                </FieldLegend>
                <FieldGroup className="gap-0 divide-y rounded-xl border [&>[data-slot=field]]:px-3.5 [&>[data-slot=field]]:py-3">
                  <form.AppField name="enabled">
                    {(field) => (
                      <field.SwitchField
                        label="同步总开关"
                        description="关闭后暂停自动处理，仍会记录推送，也可手动同步。"
                        disabled={busy}
                      />
                    )}
                  </form.AppField>
                  <form.AppField name="push">
                    {(field) => (
                      <field.SwitchField
                        label="消息推送"
                        description="收到闲鱼通知后，自动同步对应商品。"
                        disabled={busy}
                      />
                    )}
                  </form.AppField>
                  <form.AppField name="incremental">
                    {(field) => (
                      <field.SwitchField
                        label="增量扫描"
                        description="按设定间隔拉取有变动的商品，补上遗漏的推送。"
                        disabled={busy}
                      />
                    )}
                  </form.AppField>
                  <form.AppField name="full">
                    {(field) => (
                      <field.SwitchField
                        label="全量核对"
                        description="每天按北京时间核对一次授权店铺和全部商品。"
                        disabled={busy}
                      />
                    )}
                  </form.AppField>
                  <div className="bg-muted/30 text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 rounded-b-xl px-3.5 py-2.5 text-xs tabular-nums">
                    <span>待处理 {data.queued} 项</span>
                    <span>最近增量 {formatSyncCursor(data.cursor)}</span>
                    <span>最近全量 {formatDisplayValue(data.fullDay)}</span>
                  </div>
                </FieldGroup>
              </FieldSet>

              <FieldSet>
                <FieldLegend className="mb-3 flex items-center gap-2 text-sm font-semibold">
                  <Icons.sparkles
                    className="text-muted-foreground size-4"
                    aria-hidden
                  />
                  商品自动处理
                </FieldLegend>
                <FieldGroup className="gap-0 divide-y rounded-xl border [&>[data-slot=field]]:px-3.5 [&>[data-slot=field]]:py-3">
                  <form.AppField
                    name="ai"
                    listeners={{
                      onChange: ({ value }) => {
                        if (!value) form.setFieldValue("autoShowInShop", false);
                      },
                    }}
                  >
                    {(field) => (
                      <field.SwitchField
                        label="新商品 AI 属性提取"
                        description="首次同步在售商品时，从标题和描述中提取游戏属性。已忽略的商品会跳过。"
                        disabled={busy}
                      />
                    )}
                  </form.AppField>
                  <form.Subscribe selector={(s) => s.values.ai}>
                    {(aiEnabled) => (
                      <form.AppField name="autoShowInShop">
                        {(field) => (
                          <field.SwitchField
                            label="自动展示到商城"
                            description={
                              aiEnabled
                                ? "提取到至少一项属性后，为符合条件的商品开启商城展示并分配序列号。"
                                : "需先开启新商品 AI 属性提取。"
                            }
                            disabled={busy || !aiEnabled}
                          />
                        )}
                      </form.AppField>
                    )}
                  </form.Subscribe>
                </FieldGroup>
              </FieldSet>

              <FieldSet>
                <FieldLegend className="mb-3 flex items-center gap-2 text-sm font-semibold">
                  <Icons.adjustments
                    className="text-muted-foreground size-4"
                    aria-hidden
                  />
                  高级设置
                </FieldLegend>
                <div className="grid gap-4 min-[400px]:grid-cols-2">
                  <form.AppField name="minutes">
                    {(field) => (
                      <field.TextField
                        label="增量扫描间隔（分钟）"
                        description="可设为 1 至 1440 分钟。"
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
                        label="失败重试次数"
                        description="最多重试 3 次，设为 0 时仅手动重试。"
                        required
                        type="number"
                        min={0}
                        max={3}
                        disabled={busy}
                      />
                    )}
                  </form.AppField>
                </div>
              </FieldSet>
            </>
          ) : null}
        </ValidatedForm>

        <SheetFooter className="flex-row justify-end gap-2 border-t px-4 py-4 sm:px-6">
          <Button
            type="button"
            variant="outline"
            disabled={saveMutation.isPending}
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
