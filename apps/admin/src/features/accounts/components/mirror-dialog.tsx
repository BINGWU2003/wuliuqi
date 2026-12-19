"use client";
import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import type { AdminAccount } from "@wuliuqi/types";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { mirrorRequest, updateAccount, type Merchant } from "@/lib/client-api";
import { errorMessage } from "@/lib/feedback";
import { BeijingDateTime, Choice, Disclosure } from "./product-controls";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { MerchantFields } from "./merchant-fields";
type Inspection = {
  id: number;
  productId: string;
  version: string;
  digest: string;
  stored?: string;
  remote?: string;
  history: { id: string; observedAt: string; source: string }[];
  fields: string[];
  mirror: unknown;
  emails: unknown[];
  review: unknown;
  differences: { key: string; before?: unknown; after?: unknown }[];
  listings: unknown[];
  sales: unknown[];
  operations: unknown[];
  publication?: unknown;
};
export const publishNames: Record<string, string> = {
  "-1": "不可操作",
  1: "草稿箱",
  2: "待发布",
  3: "销售中",
  4: "已下架",
  5: "已售罄",
  9: "商品异常",
};
export function saleLabel(row: AdminAccount) {
  if (row.saleId)
    return (
      (row.remoteStatus === 22
        ? "已成交，仍在售"
        : row.saleSource === "wechat"
          ? "微信成交"
          : "已成交") +
      (!row.soldAt || row.soldPrice == null ? " · 待补录" : "")
    );
  return row.review === "history"
    ? "历史待核实"
    : row.review === "down"
      ? "下架待判断"
      : row.review === "stock"
        ? "售罄待核实"
        : row.protection
          ? "暂停销售"
          : "未确认成交";
}
function Editor({
  row,
  data,
  refresh,
}: {
  row: AdminAccount;
  data: Inspection;
  refresh: () => void;
}) {
  const d = JSON.parse(data.stored ?? "{}");
  const listing =
    d.publish_shop?.find((r: { status: number }) => r.status === 1) ??
    d.publish_shop?.[0];
  const initial = Object.fromEntries(
    Object.entries({ ...d, ...listing }).filter(
      ([k, v]) =>
        v != null &&
        [
          "stock",
          "original_price",
          "stuff_status",
          "express_fee",
          "sp_biz_type",
          "channel_cat_id",
          "channel_pv",
          "detail_images",
          "white_images",
          "outer_id",
          "express_way",
          "province",
          "city",
          "district",
          "service_support",
          "is_self_pickup",
        ].includes(k),
    ),
  ) as Merchant;
  const [fields, setFields] = useState(initial);
  const [schedule, setSchedule] = useState("");
  const patch = Object.fromEntries(
    Object.entries(fields).filter(
      ([k, v]) =>
        v !== undefined &&
        JSON.stringify(v) !== JSON.stringify(initial[k as keyof Merchant]),
    ),
  );
  const save = useMutation({
    mutationFn: () =>
      updateAccount(row.id, {
        version: data.version,
        ...(schedule
          ? { schedule: schedule.replace("T", " ") + ":00" }
          : { merchant: patch }),
      }),
    onSuccess: refresh,
  });
  return (
    <Disclosure title="编辑库存、类目与物流 / 定时上架">
      <MerchantFields value={fields} change={setFields} />
      {(schedule || !Object.keys(patch).length) && (
        <BeijingDateTime
          label="定时上架"
          value={schedule}
          onChange={setSchedule}
        />
      )}
      <Button
        disabled={
          save.isPending ||
          (!schedule && !Object.keys(patch).length) ||
          (!!schedule && !!Object.keys(patch).length)
        }
        onClick={() => save.mutate()}
      >
        {schedule
          ? "提交定时上架"
          : "提交闲鱼变更 " + Object.keys(patch).join("、")}
      </Button>
      {save.isError && (
        <p role="alert">{errorMessage(save.error, "提交失败")}</p>
      )}
    </Disclosure>
  );
}
export function MirrorDialog({
  rows,
  close,
  refresh,
}: {
  rows: AdminAccount[];
  close: () => void;
  refresh: () => void;
}) {
  const [onlyChanges, setOnlyChanges] = useState(false);
  const [live, setLive] = useState(false);
  const [snapshot, setSnapshot] = useState("");
  const [reason, setReason] = useState("");
  const [operation, setOperation] = useState("repair");
  const [price, setPrice] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const row = rows[0]!;
  const single = rows.length === 1;
  const query = useQuery({
    queryKey: [
      "inspection",
      rows.map((i) => [i.id, i.updatedAt]),
      live,
      snapshot,
    ],
    queryFn: async () => {
      const result: Inspection[] = [];
      for (const item of rows)
        result.push(
          await mirrorRequest<Inspection>({
            action: "inspect",
            id: item.id,
            live,
            snapshot: snapshot || undefined,
          }),
        );
      return result;
    },
    refetchOnWindowFocus: false,
    retry: false,
    gcTime: 0,
  });
  const data = query.data?.[0];
  const mutation = useMutation({
    mutationFn: (decision: string) =>
      decision === "batch"
        ? mirrorRequest<{ id: number; message: string }[]>({
            action: "batch",
            operation,
            price: operation === "price" ? Number(price) : undefined,
            items: query.data?.map(({ id, version, digest }) => ({
              id,
              version,
              digest,
            })),
          })
        : mirrorRequest({
            action: "review",
            decision,
            id: row.id,
            version: row.updatedAt,
            reason,
          }).then(() => [{ id: row.id, message: "核实结果已保存" }]),
    onSuccess: () => refresh(),
  });
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>商品核对 · {rows.length} 件</DialogTitle>
          <DialogDescription>
            预览只读取闲管家。修复按最新详情更新镜像，可能触发成交与解绑。远端写入逐条执行，可能部分失败。
          </DialogDescription>
        </DialogHeader>
        {query.isFetching && <p>正在读取商品详情…</p>}
        {query.isError && (
          <p role="alert">{errorMessage(query.error, "读取失败")}</p>
        )}
        {single && data && !live && (
          <>
            <div>
              {saleLabel(row)} · 商品 {row.remoteStatus} · 发布{" "}
              {row.publishStatus ?? "未知"} · 库存 {row.stock}
              <p>{row.syncMessage}</p>
              <p>
                {row.hiddenReason} · 最近核对{" "}
                {new Date(row.lastSyncedAt).toLocaleString()}
              </p>
            </div>
            {(row.review || row.saleId || row.protection === "revoked") && (
              <div className="space-y-2">
                <Input
                  placeholder="填写判断依据或撤销原因"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
                <Button
                  disabled={
                    !reason.trim() || mutation.isPending || mutation.isSuccess
                  }
                  onClick={() =>
                    mutation.mutate(row.saleId ? "revoke" : "dismiss")
                  }
                >
                  {row.saleId
                    ? "撤销成交（不重绑邮箱）"
                    : row.review === "down"
                      ? "暂时下架，未成交"
                      : "已核实，解除提醒"}
                </Button>
              </div>
            )}
            {!row.saleId &&
              !row.protection &&
              row.itemBizType === 2 &&
              row.specType === 1 &&
              !snapshot && (
                <Editor
                  key={data.version}
                  row={row}
                  data={data}
                  refresh={() => {
                    refresh();
                    close();
                  }}
                />
              )}
            <Choice
              label="历史快照"
              value={snapshot}
              options={[
                { value: "", label: "当前快照" },
                ...data.history.map((h) => ({
                  value: h.id,
                  label:
                    new Date(h.observedAt).toLocaleString() + " · " + h.source,
                })),
              ]}
              onChange={setSnapshot}
            />
            <Disclosure title="镜像、刊登、成交和邮箱历史">
              <pre className="overflow-auto text-xs">
                {JSON.stringify(
                  {
                    mirror: data.mirror,
                    review: data.review,
                    emails: data.emails,
                    listings: data.listings,
                    sales: data.sales,
                    operations: data.operations,
                    publication: data.publication,
                  },
                  null,
                  2,
                )}
              </pre>
            </Disclosure>
          </>
        )}
        {live && (
          <Label>
            <Checkbox checked={onlyChanges} onCheckedChange={setOnlyChanges} />
            仅查看差异（执行仍覆盖全部已选商品）
          </Label>
        )}
        {query.data?.map((p, i) =>
          onlyChanges && !p.fields.length ? null : (
            <div key={p.id} className="space-y-2 rounded-md border p-3 text-sm">
              <p>
                {p.productId} · {rows[i]?.title} · ¥{rows[i]?.price} · 状态{" "}
                {rows[i]?.remoteStatus}
              </p>
              {live && <p>差异字段 {p.fields.join("、") || "无"}</p>}
              {live &&
                p.differences.map((diff) => (
                  <div key={diff.key} className="space-y-1">
                    <strong>{diff.key}</strong>
                    <div className="grid grid-cols-2 gap-2">
                      {[diff.before, diff.after].map((value, index) => (
                        <pre
                          key={index}
                          className="bg-muted max-h-40 overflow-auto rounded p-2 text-xs whitespace-pre-wrap break-all"
                        >
                          {index ? "远端" : "快照"}{" "}
                          {value === undefined
                            ? "缺失"
                            : JSON.stringify(value, null, 2)}
                        </pre>
                      ))}
                    </div>
                  </div>
                ))}
              <Disclosure key={String(live)} title="快照与远端原文">
                <div className="grid gap-2 sm:grid-cols-2">
                  {[p.stored, p.remote].map(
                    (s, i) =>
                      s && (
                        <pre
                          key={i}
                          className="max-h-60 overflow-auto text-xs whitespace-pre-wrap break-all"
                        >
                          {i ? "远端" : "本地"} {s}
                        </pre>
                      ),
                  )}
                </div>
              </Disclosure>
            </div>
          ),
        )}
        {!live ? (
          <Button
            disabled={rows.length > 50}
            onClick={() => {
              setSnapshot("");
              setLive(true);
            }}
          >
            {rows.length > 50 ? "每批最多选择 50 件" : "只读对比最新详情"}
          </Button>
        ) : (
          data &&
          !mutation.isSuccess && (
            <>
              <Choice
                label="执行操作"
                value={operation}
                options={[
                  { value: "repair", label: "按远端详情修复本地镜像" },
                  { value: "publish", label: "提交远端上架" },
                  { value: "down", label: "提交远端下架" },
                  { value: "price", label: "统一设置远端价格" },
                ]}
                onChange={(value) => {
                  setOperation(value);
                  setConfirmed(false);
                }}
              />
              {operation === "price" && (
                <Input
                  type="number"
                  step=".01"
                  min=".01"
                  placeholder="目标价（元）"

                  value={price}
                  onChange={(e) => {
                    setPrice(e.target.value);
                    setConfirmed(false);
                  }}
                />
              )}
              <Label>
                <Checkbox checked={confirmed} onCheckedChange={setConfirmed} />{" "}
                已核对上述 {rows.length} 件商品及操作范围
              </Label>
              <Button
                disabled={
                  !confirmed ||
                  mutation.isPending ||
                  query.isFetching ||
                  (operation === "price" && !(Number(price) > 0))
                }
                onClick={() => mutation.mutate("batch")}
              >
                确认执行
              </Button>
            </>
          )
        )}
        {mutation.isError && (
          <p role="alert">
            {errorMessage(mutation.error, "操作未完成，请重新预览")}
          </p>
        )}
        {mutation.data?.map((r) => (
          <p key={r.id}>
            #{r.id} · {r.message}
          </p>
        ))}
      </DialogContent>
    </Dialog>
  );
}
