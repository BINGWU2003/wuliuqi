"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { AdminAccount } from "@wuliuqi/types";
import Link from "next/link";
import { createElement, useState } from "react";
import { toast } from "sonner";
import { Icons } from "@/components/icons";
import { Button, buttonVariants } from "@/components/ui/button";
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
import { SaleDialog } from "@/features/accounts/components/sale-dialog";
import {
  fetchAccount,
  requestJson,
  updateAccount,
  verifyProduct,
} from "@/lib/client-api";
import { errorMessage } from "@/lib/feedback";
import { XIANYU_SYNC_ENDPOINT } from "../constants";
import {
  checkAction,
  productAction,
  remoteChange,
  type SyncRow,
} from "../sync-actions";

function RemoteChangeDialog({
  item,
  action,
  onClose,
}: {
  item: AdminAccount;
  action: "stock" | "urgent";
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [quantity, setQuantity] = useState("1");
  const stock = Number(quantity);
  const editing = action === "stock";
  const valid = /^\d+$/.test(quantity) && stock <= 9999 && stock !== item.stock;
  const change = useMutation({
    mutationFn: () =>
      updateAccount(
        item.id,
        remoteChange(
          item,
          editing ? { action: "stock", stock } : { action: "urgent" },
        ),
      ),
    onSuccess: () => {
      toast.success(
        editing ? "库存修改已提交，等待闲鱼确认" : "下架已提交，等待闲鱼确认",
      );
      onClose();
    },
    onError: (err) =>
      toast.error(errorMessage(err, "提交失败，请重新同步后再试")),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: ["accounts"] });
      void qc.invalidateQueries({ queryKey: ["xianyu"] });
    },
  });
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !change.isPending) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {editing ? "修改闲鱼库存" : "确认下架闲鱼商品"}
          </DialogTitle>
          <DialogDescription className="break-words">
            {item.title}
            <br />
            {item.shopName} · 管家 #{item.productId}
          </DialogDescription>
        </DialogHeader>
        {editing ? (
          <Field>
            <FieldLabel htmlFor="new-stock">
              新库存（当前 {item.stock} 件）
            </FieldLabel>
            <Input
              id="new-stock"
              type="number"
              min={0}
              max={9999}
              step={1}
              required
              value={quantity}
              disabled={change.isPending}
              onChange={(e) => setQuantity(e.target.value)}
            />
            <p className="text-muted-foreground text-xs">
              {!valid
                ? "请输入与当前库存不同的整数，范围为 0 至 9999。"
                : stock === 0
                  ? "库存清零后，商品将无法继续销售。"
                  : stock > 1
                    ? "库存仍大于 1，重复销售提醒将保留。"
                    : "单个游戏账号建议只保留 1 件库存，避免重复销售。"}
            </p>
          </Field>
        ) : (
          <p>
            该商品已成交，仍在闲鱼销售。确认后将向闲鱼提交下架请求，保留已有成交记录。
          </p>
        )}
        <DialogFooter>
          <Button
            variant="outline"
            disabled={change.isPending}
            onClick={onClose}
          >
            取消
          </Button>
          <LoadingButton
            variant={editing && stock > 0 ? "default" : "destructive"}
            disabled={editing && !valid}
            loading={change.isPending}
            onClick={() => change.mutate()}
          >
            {editing ? "确认修改库存" : "确认下架"}
          </LoadingButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function SyncRowActions({
  row,
  writeEnabled,
}: {
  row: SyncRow;
  writeEnabled: boolean;
}) {
  const qc = useQueryClient();
  const [item, setItem] = useState<AdminAccount | null>(null);
  const target = productAction(row);
  const urgent = row.kind === "alert" && row.id.startsWith("urgent/");
  const retryId =
    row.kind === "task" && row.state === "failed"
      ? row.id
      : row.kind === "alert" && row.id.startsWith("task/")
        ? row.id.slice(5)
        : null;
  const shop = row.kind === "alert" && row.id.startsWith("shop/");
  const productLink = row.productId
    ? `/dashboard/accounts?keyword=${encodeURIComponent(row.productId)}&ignored=all`
    : null;
  const readOnly =
    !writeEnabled &&
    (target?.action === "stock" || target?.action === "urgent");
  const operation = useMutation({
    mutationFn: async (type: "product" | "ack" | "retry") => {
      if (type === "product" && target) {
        if (target.action === "sync") {
          const saved = await verifyProduct(target.id);
          if (saved.syncState === "failed")
            throw Error(saved.syncMessage || "同步异常，请查看最新提醒");
          toast.success(
            saved.syncState === "verifying"
              ? "已同步，仍在等待闲鱼确认"
              : "已同步最新商品状态",
          );
          return;
        }
        const current = await fetchAccount(target.id);
        if (row.productId && row.productId !== current.productId)
          throw Error("商品编号已变化，请刷新提醒");
        const issue = checkAction(target.action, current);
        if (issue) throw Error(issue);
        return current;
      }
      await requestJson(XIANYU_SYNC_ENDPOINT, {
        method: "POST",
        body: JSON.stringify(
          type === "ack"
            ? { action: "ack", key: row.id, version: row.updatedAt }
            : { action: "retry", id: retryId },
        ),
      });
      toast.success(type === "ack" ? "已标记为已知悉" : "已提交重试请求");
    },
    onSuccess: (product) => {
      if (product) setItem(product);
    },
    onError: (err) => toast.error(errorMessage(err, "操作失败")),
    onSettled: (product) => {
      if (product) return;
      void qc.invalidateQueries({ queryKey: ["xianyu"] });
      void qc.invalidateQueries({ queryKey: ["accounts"] });
    },
  });
  const buttonClass = "h-7 gap-1 px-1.5 text-xs max-sm:min-h-10";
  return (
    <div className="flex flex-wrap items-center justify-end gap-1.5">
      {target ? (
        <LoadingButton
          size="sm"
          variant={urgent ? "destructive" : "ghost"}
          className={buttonClass}
          disabled={operation.isPending || readOnly}
          loading={operation.isPending && operation.variables === "product"}
          onClick={() => operation.mutate("product")}
        >
          {createElement(Icons[target.icon], { className: "size-3.5" })}
          {target.label}
        </LoadingButton>
      ) : retryId ? (
        <LoadingButton
          size="sm"
          variant="ghost"
          className={buttonClass}
          disabled={operation.isPending}
          loading={operation.isPending && operation.variables === "retry"}
          onClick={() => operation.mutate("retry")}
        >
          <Icons.refresh className="size-3.5" />
          重试同步
        </LoadingButton>
      ) : shop || productLink ? (
        <Link
          className={buttonVariants({
            size: "sm",
            variant: "ghost",
            className: buttonClass,
          })}
          href={shop ? "/dashboard/xianyu/shops" : productLink!}
        >
          <Icons.externalLink className="size-3.5" />
          {shop ? "管理店铺" : "查看商品"}
        </Link>
      ) : null}
      {row.kind === "alert" && !row.acknowledged && !urgent && (
        <LoadingButton
          size="sm"
          variant="ghost"
          className={buttonClass}
          disabled={operation.isPending}
          loading={operation.isPending && operation.variables === "ack"}
          onClick={() => operation.mutate("ack")}
        >
          <Icons.check className="size-3.5" />
          已知悉
        </LoadingButton>
      )}
      {readOnly && (
        <span className="text-muted-foreground text-xs">闲鱼只读</span>
      )}
      {item &&
        target &&
        (target.action === "stock" || target.action === "urgent" ? (
          <RemoteChangeDialog
            item={item}
            action={target.action}
            onClose={() => setItem(null)}
          />
        ) : (
          <SaleDialog item={item} onClose={() => setItem(null)} />
        ))}
    </div>
  );
}
