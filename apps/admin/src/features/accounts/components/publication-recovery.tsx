"use client";
import { useState } from "react";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { mirrorRequest } from "@/lib/client-api";
import { errorMessage } from "@/lib/feedback";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmailChoice } from "./email-choice";
import { Choice, BeijingDateTime, Disclosure } from "./product-controls";

type Progress = {
  id: string;
  stage: string;
  title?: string;
  message?: string;
  productId?: string;
  shopId: string;
  requestId: string;
  updatedAt: string;
};
function Recover({ item }: { item: Progress }) {
  const qc = useQueryClient();
  const [email, setEmail] = useState<string>(),
    [productId, setId] = useState(""),
    [mode, setMode] = useState("keep"),
    [time, setTime] = useState("");
  const retry = useMutation({
    mutationFn: () =>
      mirrorRequest({
        action: "resume",
        verifyOnly: ["publishing", "verify"].includes(item.stage),
        id: item.id,
        email: email === "" ? null : email,
        productId: productId || undefined,
        schedule:
          mode === "now"
            ? null
            : mode === "time"
              ? time.replace("T", " ") + ":00"
              : undefined,
      }),
    onSuccess: () => toast.success("已继续原商品操作，请核对最新状态"),
    onError: (e) => toast.error(errorMessage(e, "恢复失败")),
    onSettled: () => {
      for (const key of ["accounts", "emails", "xianyu"])
        void qc.invalidateQueries({ queryKey: [key] });
    },
  });
  const unknown = !item.productId;
  return (
    <section className="space-y-2 rounded-lg border p-3">
      <p>
        {item.title} · 店铺 {item.shopId} · {item.productId || "待核实创建结果"}{" "}
        · {new Date(item.updatedAt).toLocaleString()}
      </p>
      <p className="text-muted-foreground text-xs break-all">
        请求号 {item.requestId}
      </p>
      {item.message && <p>{item.message}</p>}
      {unknown && (
        <Input
          value={productId}
          placeholder="请先核实同店草稿，再填写闲管家商品 ID"
          onChange={(e) => setId(e.target.value.trim())}
        />
      )}
      {item.stage === "local" && (
        <>
          <p>默认保留原邮箱，可重新选择或清空。</p>
          <EmailChoice value={email ?? ""} onChange={setEmail} />
          <Button variant="outline" onClick={() => setEmail("")}>
            {email === "" ? "将不绑定邮箱" : "不绑定邮箱"}
          </Button>
        </>
      )}
      {item.stage === "ready" && (
        <>
          <Choice
            label="上架方式"
            value={mode}
            options={[
              { label: "继续原操作", value: "keep" },
              { label: "立即上架", value: "now" },
              { label: "重新排期", value: "time" },
            ]}
            onChange={setMode}
          />
          {mode === "time" && (
            <BeijingDateTime label="上架时间" value={time} onChange={setTime} />
          )}
        </>
      )}
      {["publishing", "verify"].includes(item.stage) ? (
        <Button
          variant="outline"
          disabled={retry.isPending}
          onClick={() => retry.mutate()}
        >
          重新核实上架结果
        </Button>
      ) : (
        <Button
          disabled={
            retry.isPending ||
            (unknown && !productId) ||
            (mode === "time" && !time)
          }
          onClick={() => {
            if (
              !unknown ||
              window.confirm(
                "已在闲管家核实该商品属于本次创建，确认关联并继续原操作？",
              )
            )
              retry.mutate();
          }}
        >
          {unknown
            ? "核实并关联草稿"
            : item.stage === "local"
              ? "继续保存本地资料"
              : "仅重试上架"}
        </Button>
      )}
    </section>
  );
}
export function PublicationRecovery() {
  const q = useQuery({
    queryKey: ["xianyu", "progress"],
    refetchInterval: (query) =>
      query.state.data?.some((i) => i.stage === "publishing") ? 15000 : false,
    queryFn: () => mirrorRequest<Progress[]>({ action: "progress" }),
  });
  if (q.isError)
    return (
      <Button variant="outline" onClick={() => void q.refetch()}>
        重新加载未完成的发布
      </Button>
    );
  if (!q.data?.length) return null;
  return (
    <div className="mb-3">
      <Disclosure title="发布记录 · 有未完成的操作">
        {q.data.map((item) => (
          <Recover key={item.id} item={item} />
        ))}
      </Disclosure>
    </div>
  );
}
