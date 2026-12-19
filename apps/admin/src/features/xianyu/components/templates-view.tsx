"use client";
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import PageContainer from "@/components/layout/page-container";
import { Choice } from "@/features/accounts/components/product-controls";
import {
  MerchantFields,
  fromProfile,
} from "@/features/accounts/components/merchant-fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogHeader,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  fetchLocalShops,
  fetchAccounts,
  mirrorRequest,
  type LocalShopItem,
  type Merchant,
} from "@/lib/client-api";
import { formatDate } from "@/lib/format";
import { errorMessage } from "@/lib/feedback";
type Template = LocalShopItem["templates"][number];
type Draft = {
  mode: "save" | "delete" | "extract";
  base?: Template;
  source?: string;
  name: string;
  fields: Merchant;
};
const empty: Draft = { mode: "save", name: "", fields: { express_way: 5 } };
export function TemplatesView() {
  const params = useSearchParams(),
    qc = useQueryClient();
  const [selected, setShop] = useState(params.get("shopId") ?? "");
  const [search, setSearch] = useState(params.get("productId") ?? "");
  const [draft, setDraft] = useState<Draft | null>(
    search ? { ...empty, mode: "extract" } : null,
  );
  const [replacement, setReplacement] = useState("");
  const shops = useQuery({
    queryKey: ["xianyu", "shops"],
    queryFn: fetchLocalShops,
  });
  const shop =
    shops.data?.shops.find((s) => s.id === selected) ??
    (!selected ? shops.data?.shops[0] : undefined);
  const results = useQuery({
    queryKey: ["accounts", "template", shop?.id, search],
    queryFn: () =>
      fetchAccounts({ shop_id: shop!.id, keyword: search, limit: 30 }),
    enabled: !!shop && draft?.mode === "extract",
  });
  const save = useMutation({
    mutationFn: async ({
      operation,
      t,
    }: {
      operation: "check" | "delete" | "default" | "save";
      t?: Template;
    }) => {
      const fields = draft?.fields;
      return mirrorRequest<Template>({
        action: "profile",
        operation,
        id: t?.id,
        version: t?.version,
        name: draft?.name || t?.name,
        shopId: shop!.id,
        isDefault: !!t?.isDefault,
        productId: draft?.source,
        replacement: replacement || undefined,
        profile: fields
          ? {
              ...fields,
              item_biz_type: 2,
              shops: [{ ...fields, authorize_id: shop!.id }],
            }
          : t?.profile,
      });
    },
    onSuccess: async (t) => {
      setDraft(null);
      setReplacement("");
      await qc.invalidateQueries({ queryKey: ["xianyu"] });
      toast.success(t.checkError || t.issue || "模板已更新");
    },
    onError: (e) => toast.error(errorMessage(e, "操作失败，请刷新后重试")),
  });
  const extract = useMutation({
    mutationFn: (productId: string) =>
      mirrorRequest<Record<string, unknown>>({
        action: "template",
        productId,
        shopId: shop!.id,
      }),
    onSuccess: (profile, source) =>
      setDraft({ ...empty, source, fields: fromProfile(profile) }),
    onError: (e) => toast.error(errorMessage(e, "无法提取模板")),
  });
  const locked = save.isPending || extract.isPending;
  const replaceRequired =
    draft?.mode === "delete" &&
    draft.base?.isDefault &&
    (shop?.templates.length ?? 0) > 1;
  return (
    <PageContainer
      pageTitle="商品模板"
      pageDescription="按店铺维护建品参数。修改模板仅影响后续新建商品。"
      pageHeaderAction={
        <div className="flex gap-2">
          <Button
            variant="outline"
            disabled={!shop}
            onClick={() => {
              setSearch("");
              setDraft({ ...empty, mode: "extract" });
            }}
          >
            从商品提取
          </Button>
          <Button disabled={!shop} onClick={() => setDraft(empty)}>
            新建模板
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="max-w-xs">
          <Choice
            label="授权店铺"
            options={(shops.data?.shops ?? []).map((s) => ({
              value: s.id,
              label: s.name,
            }))}
            value={shop?.id ?? ""}
            onChange={setShop}
          />
        </div>
        {shops.isError ? (
          <Button onClick={() => void shops.refetch()}>重新加载店铺</Button>
        ) : !shops.isLoading && !shop ? (
          <p>请先同步授权店铺</p>
        ) : null}
        {shop && !shop.templates.length && (
          <p className="text-muted-foreground text-sm">
            还没有模板。可从同店商品提取配置，第一份模板会自动设为默认。
          </p>
        )}
        {shop?.templates.map((t) => (
          <section
            key={t.id}
            className="bg-card rounded-xl border p-4 space-y-3"
          >
            <div className="flex items-center gap-3">
              <h2 className="font-semibold">{t.name}</h2>
              {t.isDefault && (
                <span className="text-primary text-sm">默认</span>
              )}
              <span className="text-muted-foreground text-sm">
                v{t.version}
              </span>
            </div>
            <p className="text-sm">
              {t.validity === "valid"
                ? "可用"
                : t.validity === "invalid"
                  ? "已失效"
                  : t.validity === "incomplete"
                    ? "待完善"
                    : "待检查"}{" "}
              · {t.checkedAt ? formatDate(t.checkedAt) : "尚未检查"} · 更新于{" "}
              {formatDate(t.updatedAt)}
            </p>
            {(t.issue || t.checkError) && (
              <p className="text-destructive text-sm">
                {t.checkError || t.issue}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                onClick={() =>
                  setDraft({
                    ...empty,
                    name: t.name,
                    base: t,
                    fields: fromProfile(t.profile),
                  })
                }
              >
                编辑
              </Button>
              <Button
                variant="outline"
                onClick={() =>
                  setDraft({
                    ...empty,
                    name: t.name + " 副本",
                    fields: fromProfile(t.profile),
                  })
                }
              >
                复制
              </Button>
              <Button
                variant="outline"
                disabled={locked}
                onClick={() => save.mutate({ operation: "check", t })}
              >
                检查模板
              </Button>
              {!t.isDefault && (
                <Button
                  variant="outline"
                  disabled={locked}
                  onClick={() => save.mutate({ operation: "default", t })}
                >
                  设为默认
                </Button>
              )}
              <Button
                variant="destructive"
                disabled={locked}
                onClick={() => {
                  setReplacement("");
                  setDraft({ ...empty, mode: "delete", base: t });
                }}
              >
                删除
              </Button>
            </div>
          </section>
        ))}
      </div>
      <Dialog
        open={!!draft && !!shop}
        onOpenChange={(open) => {
          if (!open && !locked) setDraft(null);
        }}
      >
        {draft && shop && (
          <DialogContent className="sm:max-w-2xl max-h-[90dvh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>
                {draft.mode === "delete"
                  ? "删除模板 " + draft.base?.name
                  : draft.mode === "extract"
                    ? "选择来源商品"
                    : draft.base
                      ? "编辑模板"
                      : "新建模板"}
              </DialogTitle>
              <DialogDescription>
                {shop.name} ·{" "}
                {draft.mode === "delete"
                  ? shop.templates.length === 1
                    ? "删除最后一个模板后，该店将暂停新建商品。"
                    : "不会修改已发布的商品。"
                  : draft.mode === "extract"
                    ? "仅支持同店普通单规格商品，选择后可预览。"
                    : "缺少必填配置时可保存为待完善模板。"}
              </DialogDescription>
            </DialogHeader>
            {draft.mode === "extract" ? (
              <>
                <Input
                  placeholder="标题、序列号或闲管家商品 ID"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                {results.isError && <p>搜索失败，请重试</p>}
                {results.data?.list.map((p) => (
                  <Button
                    key={p.id}
                    variant="outline"
                    className="h-auto justify-start whitespace-normal text-left"
                    disabled={locked || p.specType !== 1 || p.itemBizType !== 2}
                    onClick={() => extract.mutate(p.productId)}
                  >
                    {p.serialNumber} {p.title} · {p.productId}
                  </Button>
                ))}
                {results.data?.list.length === 0 && "未找到商品"}
              </>
            ) : draft.mode === "delete" ? (
              replaceRequired && (
                <Choice
                  label="新的默认模板"
                  options={shop.templates
                    .filter((t) => t.id !== draft.base?.id)
                    .map((t) => ({ label: t.name, value: t.id }))}
                  value={replacement}
                  onChange={setReplacement}
                />
              )
            ) : (
              <>
                <Label htmlFor="templateName">模板名称</Label>
                <Input
                  id="templateName"
                  maxLength={40}
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                />
                <MerchantFields
                  template
                  value={draft.fields}
                  change={(fields) => setDraft({ ...draft, fields })}
                />
              </>
            )}
            <DialogFooter>
              <Button
                disabled={locked}
                variant="outline"
                onClick={() => setDraft(null)}
              >
                取消
              </Button>
              {draft.mode !== "extract" && (
                <Button
                  disabled={
                    locked ||
                    !!(replaceRequired && !replacement) ||
                    (draft.mode === "save" && !draft.name.trim())
                  }
                  onClick={() =>
                    save.mutate({
                      operation: draft.mode === "delete" ? "delete" : "save",
                      t: draft.base,
                    })
                  }
                >
                  {draft.mode === "delete" ? "确认删除" : "保存模板"}
                </Button>
              )}
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </PageContainer>
  );
}
