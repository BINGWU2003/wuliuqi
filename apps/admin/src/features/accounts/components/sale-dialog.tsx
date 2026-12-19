"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { AdminAccount } from "@wuliuqi/types";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { LoadingButton } from "@/components/ui/loading-button";
import { mirrorRequest, sellAccount } from "@/lib/client-api";
import { errorMessage } from "@/lib/feedback";
import { EMPTY_VALUE, formatPrice } from "@/lib/format";
import { BeijingDateTime, Choice } from "./product-controls";

export function SaleDialog({
  item,
  onClose,
}: {
  item: AdminAccount;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [saleReason, setSaleReason] = useState<string | null>(null);
  const [soldAt, setSoldAt] = useState(() =>
    item.soldAt
      ? new Date(Date.parse(item.soldAt) + 28800000).toISOString().slice(0, 16)
      : "",
  );
  const [saleSource, setSaleSource] = useState(
    item.saleSource === "unknown" ? "" : (item.saleSource ?? ""),
  );

  function finish() {
    for (const key of ["accounts", "xianyu", "statistics", "emails"])
      void queryClient.invalidateQueries({ queryKey: [key] });
    onClose();
  }

  const sellMutation = useMutation({
    mutationFn: (input: {
      id: number;
      soldPrice: number;
      saleSource: "wechat" | "xianyu" | "other";
      soldAt: string;
      remark?: string;
    }) =>
      sellAccount(input.id, input.soldPrice, {
        version: item.updatedAt,
        soldAt: input.soldAt,
        saleSource: input.saleSource,
        remark: input.remark,
      }),
    onError: (err) => toast.error(errorMessage(err, "记录成交失败")),
    onSuccess: (saved) => {
      toast.success(
        item.saleId
          ? "成交信息已补录"
          : saved.syncState === "failed"
            ? "已记录售出，但闲鱼下架需人工核对"
            : "已记录成交，远端状态以核实结果为准",
      );
      finish();
    },
  });

  const resolveSaleMutation = useMutation({
    mutationFn: (reason: string) =>
      mirrorRequest({
        action: "review",
        decision: item.saleId ? "revoke" : "dismiss",
        id: item.id,
        version: item.updatedAt,
        reason,
      }),
    onSuccess: () => {
      toast.success(item.saleId ? "已撤销成交" : "已确认未成交");
      finish();
    },
    onError: (err) => toast.error(errorMessage(err, "更新成交状态失败")),
  });

  const busy = sellMutation.isPending || resolveSaleMutation.isPending;
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-sm">
        {saleReason !== null ? (
          <>
            <DialogHeader>
              <DialogTitle>
                {item.saleId ? "撤销成交" : "确认未成交"}
              </DialogTitle>
              <DialogDescription>
                {item.title} ·{" "}
                {item.saleId
                  ? "撤销后不会自动重新绑定邮箱。"
                  : "确认该商品未成交后，将解除对应的成交提醒或撤销保护。"}
              </DialogDescription>
            </DialogHeader>
            <Field>
              <FieldLabel htmlFor="sale-reason">
                {item.saleId ? "撤销原因" : "判断依据"}
              </FieldLabel>
              <Input
                id="sale-reason"
                required
                maxLength={500}
                value={saleReason}
                onChange={(e) => setSaleReason(e.target.value)}
              />
            </Field>
            <DialogFooter>
              <Button
                variant="outline"
                disabled={resolveSaleMutation.isPending}
                onClick={() => setSaleReason(null)}
              >
                返回
              </Button>
              <LoadingButton
                variant={item.saleId ? "destructive" : "default"}
                loading={resolveSaleMutation.isPending}
                disabled={!saleReason.trim()}
                onClick={() => resolveSaleMutation.mutate(saleReason.trim())}
              >
                {item.saleId ? "确认撤销成交" : "确认未成交"}
              </LoadingButton>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>
                {item.saleId
                  ? "补录成交信息"
                  : item.review
                    ? "确认成交状态"
                    : "确认商品已售出"}
              </DialogTitle>
              <DialogDescription>
                {item.title} · 管家 #{item.productId}
                <br />
                {item.saleId
                  ? "补齐实际成交信息。有成本依据的成交会计入利润统计。"
                  : "确认成交后将关闭商城展示并释放绑定邮箱。仍在售的商品会同时申请下架。"}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-2 py-2">
              <div className="text-muted-foreground text-xs">
                挂牌价：{formatPrice(item.price)} · 成本价：
                {item.costKnown === false
                  ? EMPTY_VALUE
                  : formatPrice(item.costPrice)}
              </div>
              <form
                id="sell-price"
                className="space-y-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!soldAt || !saleSource)
                    return toast.error("请选择实际成交时间和成交渠道");
                  const f = new FormData(e.currentTarget);
                  sellMutation.mutate({
                    id: item.id,
                    soldPrice: Number(f.get("soldPrice")),
                    saleSource: saleSource as "wechat" | "xianyu" | "other",
                    soldAt: new Date(soldAt + ":00+08:00").toISOString(),
                    remark: (f.get("remark") as string) || undefined,
                  });
                }}
              >
                <Field>
                  <FieldLabel htmlFor="sale-amount">
                    实际成交价（元）
                  </FieldLabel>
                  <Input
                    id="sale-amount"
                    name="soldPrice"
                    type="number"
                    min="0"
                    step=".01"
                    required
                    defaultValue={item.soldPrice}
                  />
                </Field>
                <BeijingDateTime
                  required
                  label="实际成交时间"
                  value={soldAt}
                  onChange={setSoldAt}
                />
                <Choice
                  label="成交渠道"
                  required
                  value={saleSource}
                  onChange={setSaleSource}
                  options={[
                    { value: "", label: "请选择" },
                    { value: "wechat", label: "微信" },
                    { value: "xianyu", label: "闲鱼" },
                    { value: "other", label: "其他" },
                  ]}
                />
                <Field>
                  <FieldLabel htmlFor="sale-remark">成交备注</FieldLabel>
                  <Input id="sale-remark" name="remark" />
                </Field>
              </form>
            </div>
            <DialogFooter>
              {(item.saleId ||
                item.review ||
                item.protection === "revoked") && (
                <Button
                  variant="ghost"
                  disabled={sellMutation.isPending}
                  onClick={() => setSaleReason("")}
                >
                  {item.saleId ? "撤销成交" : "未成交"}
                </Button>
              )}
              <Button variant="outline" disabled={busy} onClick={onClose}>
                取消
              </Button>
              <LoadingButton
                disabled={!soldAt || !saleSource}
                loading={sellMutation.isPending}
                loadingLabel="提交中…"
                type="submit"
                form="sell-price"
              >
                {item.saleId ? "保存成交信息" : "确认成交"}
              </LoadingButton>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
