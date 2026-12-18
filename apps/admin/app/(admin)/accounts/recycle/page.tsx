"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@wuliuqi/ui/components/button";
import { Badge } from "@wuliuqi/ui/components/badge";
import { toast } from "@wuliuqi/ui/components/sonner";
import type { recycleBin, restoreAdminAccount } from "@wuliuqi/domain";
import { requestJson } from "@/lib/client-api";
import { formatDate } from "@/lib/format";
import { errorMessage } from "@/lib/feedback";

const endpoint = "/api/accounts/recycle";
type Records = Awaited<ReturnType<typeof recycleBin>>;
export default function RecyclePage() {
  const [records, setRecords] = useState<Records>();
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    requestJson<Records>(endpoint + "?page=" + page, {
      signal: controller.signal,
    })
      .then((data) => {
        if (!controller.signal.aborted) setRecords(data);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(errorMessage(e, "加载失败"));
      });
    return () => controller.abort();
  }, [page, revision]);
  function load(next: number) {
    setError("");
    setRecords(undefined);
    setPage(next);
    setRevision((v) => v + 1);
  }
  async function restore(row: Records["list"][number]) {
    setBusy(true);
    try {
      const result = await requestJson<
        Awaited<ReturnType<typeof restoreAdminAccount>>
      >(endpoint, {
        method: "POST",
        body: JSON.stringify({ id: row.id, deletedAt: row.deletedAt }),
      });
      if (result.needsEmail) toast.warning("已恢复为下架账号，请重新绑定邮箱");
      else toast.success(result.sold ? "已恢复为已售账号" : "已恢复为下架账号");
      load(records?.list.length === 1 && page > 1 ? page - 1 : page);
    } catch (e) {
      toast.error(errorMessage(e, "恢复失败"));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="space-y-4">
      <Button variant="outline" asChild>
        <Link href="/accounts">返回账号列表</Link>
      </Button>
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">回收站</h1>
        <Button variant="outline" disabled={busy} onClick={() => load(page)}>
          刷新
        </Button>
      </div>
      <p className="text-sm text-muted-foreground">
        恢复后保持下架或已售状态。原邮箱仍可用时将重新绑定。
      </p>
      {error ? (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      ) : !records ? (
        <p>正在加载…</p>
      ) : !records.list.length ? (
        <p className="rounded-xl border border-dashed p-8 text-center text-muted-foreground">
          回收站为空
        </p>
      ) : (
        records.list.map((row) => {
          const pending =
            row.publication &&
            !["confirmed", "cancelled"].includes(row.publication.state);
          return (
            <article
              key={row.id}
              className="flex flex-wrap items-center gap-3 rounded-xl border bg-card p-4"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap gap-2">
                  <strong>{row.serialNumber}</strong>
                  <Badge variant="secondary">
                    {row.sold ? "已售归档" : "已下架"}
                  </Badge>
                </div>
                <p className="break-words">{row.title}</p>
                <Link
                  className="text-sm underline"
                  href={"/xianyu/operations?accountId=" + row.id}
                >
                  查看商品历史
                </Link>
                <p className="text-sm text-muted-foreground">
                  {formatDate(row.deletedAt)} 移入
                </p>
                {pending && (
                  <Link
                    className="text-sm underline"
                    href="/xianyu?view=publications"
                  >
                    {row.publication?.message || "请核对闲鱼下架情况"} ·
                    发布记录
                  </Link>
                )}
              </div>
              <Button
                variant="outline"
                disabled={busy || !!pending}
                onClick={() => void restore(row)}
              >
                恢复
              </Button>
            </article>
          );
        })
      )}
      {records && records.total > 20 && (
        <div className="flex items-center justify-between">
          <Button disabled={busy || page === 1} onClick={() => load(page - 1)}>
            上一页
          </Button>
          第 {page} 页 · 共 {records.total} 条
          <Button
            disabled={busy || page * 20 >= records.total}
            onClick={() => load(page + 1)}
          >
            下一页
          </Button>
        </div>
      )}
    </section>
  );
}
