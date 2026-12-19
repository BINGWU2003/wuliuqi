"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  DEFAULT_GAME_KEY,
  type GameAttributeDefinition,
  type GameAttributeOption,
  type GameAttributeType,
} from "@wuliuqi/types";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { attributeFormSchema } from "../attribute-form-schema";
import { CellTooltip } from "@/components/cell-tooltip";
import { DataTableSkeleton } from "@/components/data-table/data-table-skeleton";
import { Icons } from "@/components/icons";
import PageContainer from "@/components/layout/page-container";
import { AlertModal } from "@/components/modal/alert-modal";
import { EnabledStatusBadge } from "@/components/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
import { FieldGroup, RequiredMark, FieldError } from "@/components/ui/field";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  clearAttributeDefinitionValues,
  createAttributeDefinition,
  deleteAttributeDefinition,
  fetchAttributeDefinitions,
  updateAttributeDefinition,
} from "@/lib/client-api";
import { errorMessage } from "@/lib/feedback";
import { ValidatedForm } from "@/components/forms/validation";
import { useAppForm } from "@/lib/form";
import {
  EMPTY_VALUE,
  formatDisplayValue,
  isEmptyDisplayValue,
} from "@/lib/format";
import { cn } from "@/lib/utils";

type AttributeFormValues = {
  label: string;
  attrKey: string;
  type: GameAttributeType;
  unit: string;
  enabled: "true" | "false";
  sortOrder?: number;
  options: GameAttributeOption[];
};

const EMPTY_VALUES: AttributeFormValues = {
  label: "",
  attrKey: "",
  type: "number",
  unit: "个",
  enabled: "true",
  sortOrder: 0,
  options: [],
};

function getOptionSummary(definition: GameAttributeDefinition) {
  if (definition.type === "number") {
    return isEmptyDisplayValue(definition.unit)
      ? EMPTY_VALUE
      : `单位：${definition.unit}`;
  }
  if (isEmptyDisplayValue(definition.options)) return EMPTY_VALUE;
  return definition.options.map((o) => formatDisplayValue(o.label)).join("、");
}

export function AttributeDefinitionsView() {
  const queryClient = useQueryClient();
  const gameKey = DEFAULT_GAME_KEY;

  const [editingId, setEditingId] = useState<number | undefined>(undefined);
  const [formOpen, setFormOpen] = useState(false);
  const [confirmTarget, setConfirmTarget] = useState<{
    type: "clear" | "delete";
    definition: GameAttributeDefinition;
  } | null>(null);

  const definitionsQuery = useQuery({
    queryKey: ["attribute-definitions", gameKey],
    queryFn: () => fetchAttributeDefinitions(gameKey),
  });

  const definitions = useMemo(
    () => definitionsQuery.data ?? [],
    [definitionsQuery.data],
  );
  const sortedDefinitions = useMemo(
    () =>
      [...definitions].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id),
    [definitions],
  );

  const editingDefinition = useMemo(
    () =>
      editingId === undefined
        ? undefined
        : definitions.find((d) => d.id === editingId),
    [definitions, editingId],
  );
  const identityLocked = (editingDefinition?.usageCount ?? 0) > 0;

  const invalidate = () =>
    void queryClient.invalidateQueries({ queryKey: ["attribute-definitions"] });

  const saveMutation = useMutation({
    mutationFn: async (values: AttributeFormValues) => {
      const options =
        values.type === "select"
          ? values.options.map((opt) => ({
              label: opt.label.trim(),
              value: opt.value.trim(),
            }))
          : [];
      const payload = {
        gameKey,
        attrKey: values.attrKey.trim(),
        label: values.label.trim(),
        type: values.type,
        unit:
          values.type === "number"
            ? values.unit.trim() || undefined
            : undefined,
        options,
        enabled: values.enabled === "true",
        sortOrder: values.sortOrder ?? 0,
      };
      return editingId
        ? updateAttributeDefinition(editingId, payload)
        : createAttributeDefinition(payload);
    },
    onSuccess: () => {
      toast.success(editingId ? "属性配置已保存" : "属性配置已创建");
      setFormOpen(false);
      setEditingId(undefined);
      invalidate();
    },
  });

  const form = useAppForm({
    defaultValues: EMPTY_VALUES,
    validators: { onChange: attributeFormSchema },
    onSubmit: async ({ value }) => {
      await saveMutation.mutateAsync(value);
    },
  });

  const confirmMutation = useMutation({
    mutationFn: async (target: {
      type: "clear" | "delete";
      definition: GameAttributeDefinition;
    }) => {
      if (target.type === "clear") {
        const result = await clearAttributeDefinitionValues(
          target.definition.id,
        );
        return `已清空 ${result.clearedCount} 个账号的属性值`;
      }
      await deleteAttributeDefinition(target.definition.id);
      return "属性配置已删除";
    },
    onSuccess: (message) => {
      toast.success(message);
      setConfirmTarget(null);
      invalidate();
    },
    onError: (err) =>
      toast.error(
        errorMessage(
          err,
          confirmTarget?.type === "clear"
            ? "清空属性值失败"
            : "删除属性配置失败",
        ),
      ),
  });

  function openCreate() {
    setEditingId(undefined);
    form.reset(EMPTY_VALUES);
    setFormOpen(true);
  }

  function openEdit(def: GameAttributeDefinition) {
    setEditingId(def.id);
    form.reset({
      label: def.label,
      attrKey: def.attrKey,
      type: def.type,
      unit: def.unit ?? "",
      enabled: def.enabled ? "true" : "false",
      sortOrder: def.sortOrder,
      options: def.options.length > 0 ? def.options : [],
    });
    setFormOpen(true);
  }

  return (
    <PageContainer
      pageTitle="属性定义"
      pageDescription={`共 ${definitions.length} 个 CODM 自定义属性，用于账号表单与商城筛选。`}
      pageHeaderAction={
        <>
          <Button
            variant="outline"
            disabled={definitionsQuery.isFetching}
            onClick={() => void definitionsQuery.refetch()}
          >
            <Icons.refresh
              className={cn(
                "size-4",
                definitionsQuery.isFetching && "animate-spin",
              )}
            />
            刷新
          </Button>
          <Button onClick={openCreate}>
            <Icons.add className="size-4" />
            新建属性
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {/* Mobile Cards */}
        <div
          aria-busy={definitionsQuery.isFetching || undefined}
          className={cn(
            "grid gap-3 transition-opacity lg:hidden",
            !definitionsQuery.isLoading &&
              definitionsQuery.isFetching &&
              "opacity-60 delay-150",
          )}
        >
          {definitionsQuery.isLoading ? (
            Array.from({ length: 3 }).map((_, i) => (
              <Card key={i} className="py-0 shadow-none">
                <CardContent className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1.5">
                      <Skeleton className="h-4 w-24" />
                      <Skeleton className="h-3 w-32" />
                    </div>
                    <Skeleton className="h-5 w-12 rounded-full" />
                  </div>
                  <div className="flex gap-3">
                    <Skeleton className="h-3.5 w-16" />
                    <Skeleton className="h-3.5 w-20" />
                    <Skeleton className="h-3.5 w-14" />
                  </div>
                  <Skeleton className="h-7 w-full rounded-md" />
                  <div className="border-border flex gap-2 border-t pt-2.5">
                    <Skeleton className="h-8 flex-1 rounded-md" />
                    <Skeleton className="h-8 w-16 rounded-md" />
                    <Skeleton className="h-8 w-8 rounded-md" />
                  </div>
                </CardContent>
              </Card>
            ))
          ) : sortedDefinitions.length === 0 ? (
            <Empty className="border">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <Icons.adjustments />
                </EmptyMedia>
                <EmptyTitle>暂无属性配置</EmptyTitle>
                <EmptyDescription>
                  新建自定义账号属性后，可在编辑账号时快速录入与筛选。
                </EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <Button size="sm" onClick={openCreate}>
                  <Icons.add className="size-4" />
                  新建属性
                </Button>
              </EmptyContent>
            </Empty>
          ) : (
            sortedDefinitions.map((def) => {
              const usageCount = def.usageCount ?? 0;
              return (
                <Card key={def.id} className="py-0 shadow-none">
                  <CardContent className="space-y-3 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-medium">
                          {formatDisplayValue(def.label)}
                        </div>
                        <div className="text-muted-foreground font-mono text-xs">
                          {def.attrKey}
                        </div>
                      </div>
                      <EnabledStatusBadge enabled={def.enabled} />
                    </div>
                    <div className="text-muted-foreground flex flex-wrap gap-3 text-xs">
                      <span>
                        类型：{def.type === "number" ? "数字" : "下拉"}
                      </span>
                      <span>使用账号：{usageCount}</span>
                      <span>排序：{def.sortOrder}</span>
                    </div>
                    <p className="bg-muted/50 rounded-md px-2.5 py-1.5 text-xs">
                      {getOptionSummary(def)}
                    </p>
                    <div className="border-border flex items-center justify-end gap-4 border-t pt-2.5">
                      <button
                        type="button"
                        className="text-primary hover:text-primary/80 inline-flex cursor-pointer items-center gap-1 text-xs font-medium whitespace-nowrap transition-colors outline-none focus-visible:underline"
                        onClick={() => openEdit(def)}
                      >
                        <Icons.edit className="size-3.5" />
                        编辑
                      </button>
                      {usageCount > 0 ? (
                        <button
                          type="button"
                          className="text-muted-foreground hover:text-foreground inline-flex cursor-pointer items-center gap-1 text-xs font-medium whitespace-nowrap transition-colors outline-none focus-visible:underline disabled:pointer-events-none disabled:opacity-40"
                          disabled={confirmMutation.isPending}
                          onClick={() =>
                            setConfirmTarget({ type: "clear", definition: def })
                          }
                        >
                          <Icons.xCircle className="size-3.5" />
                          清空值
                        </button>
                      ) : null}
                      <button
                        type="button"
                        className="text-destructive hover:text-destructive/80 inline-flex cursor-pointer items-center gap-1 text-xs font-medium whitespace-nowrap transition-colors outline-none focus-visible:underline disabled:pointer-events-none disabled:opacity-40"
                        disabled={usageCount > 0 || confirmMutation.isPending}
                        onClick={() =>
                          setConfirmTarget({ type: "delete", definition: def })
                        }
                      >
                        <Icons.trash className="size-3.5" />
                        删除
                      </button>
                    </div>
                  </CardContent>
                </Card>
              );
            })
          )}
        </div>

        {/* Desktop Table */}
        <div className="hidden lg:block">
          {definitionsQuery.isLoading ? (
            <DataTableSkeleton
              columnCount={7}
              rowCount={6}
              withViewOptions={false}
              withPagination={false}
              cellWidths={[
                "180px",
                "84px",
                "240px",
                "84px",
                "96px",
                "84px",
                "140px",
              ]}
            />
          ) : (
            <Card
              aria-busy={definitionsQuery.isFetching || undefined}
              className={cn(
                "overflow-hidden py-0 shadow-none transition-opacity",
                definitionsQuery.isFetching && "opacity-60 delay-150",
              )}
            >
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>属性</TableHead>
                    <TableHead>类型</TableHead>
                    <TableHead>选项 / 单位</TableHead>
                    <TableHead>状态</TableHead>
                    <TableHead>使用账号</TableHead>
                    <TableHead>排序</TableHead>
                    <TableHead className="text-right">操作</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sortedDefinitions.length === 0 ? (
                    <TableRow className="hover:bg-transparent">
                      <TableCell colSpan={7} className="p-0 text-center">
                        <Empty className="border-0 py-10">
                          <EmptyHeader>
                            <EmptyMedia variant="icon">
                              <Icons.adjustments />
                            </EmptyMedia>
                            <EmptyTitle>暂无属性配置</EmptyTitle>
                            <EmptyDescription>
                              新建自定义账号属性后，可在编辑账号时快速录入与筛选。
                            </EmptyDescription>
                          </EmptyHeader>
                          <EmptyContent>
                            <Button size="sm" onClick={openCreate}>
                              <Icons.add className="size-4" />
                              新建属性
                            </Button>
                          </EmptyContent>
                        </Empty>
                      </TableCell>
                    </TableRow>
                  ) : (
                    sortedDefinitions.map((def) => {
                      const usageCount = def.usageCount ?? 0;
                      return (
                        <TableRow key={def.id}>
                          <TableCell className="max-w-52">
                            <CellTooltip
                              text={def.label}
                              className="font-medium"
                            />
                            <div className="text-muted-foreground font-mono text-xs">
                              {def.attrKey}
                            </div>
                          </TableCell>
                          <TableCell>
                            {def.type === "number" ? "数字" : "下拉"}
                          </TableCell>
                          <TableCell className="max-w-72">
                            {def.type === "number" ||
                            isEmptyDisplayValue(def.options) ? (
                              <span className="text-muted-foreground text-sm">
                                {getOptionSummary(def)}
                              </span>
                            ) : (
                              <div className="flex flex-wrap gap-1">
                                {def.options.slice(0, 4).map((opt) => (
                                  <Badge
                                    key={opt.value}
                                    variant="secondary"
                                    className="font-normal"
                                  >
                                    {formatDisplayValue(opt.label)}
                                  </Badge>
                                ))}
                                {def.options.length > 4 ? (
                                  <Badge variant="outline">
                                    +{def.options.length - 4}
                                  </Badge>
                                ) : null}
                              </div>
                            )}
                          </TableCell>
                          <TableCell>
                            <EnabledStatusBadge enabled={def.enabled} />
                          </TableCell>
                          <TableCell className="tabular-nums">
                            {usageCount}
                          </TableCell>
                          <TableCell className="tabular-nums">
                            {def.sortOrder}
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-3">
                              <button
                                type="button"
                                className="text-primary hover:text-primary/80 inline-flex cursor-pointer items-center gap-1 text-xs font-medium whitespace-nowrap transition-colors outline-none focus-visible:underline"
                                onClick={() => openEdit(def)}
                              >
                                <Icons.edit className="size-3.5" />
                                编辑
                              </button>
                              {usageCount > 0 ? (
                                <button
                                  type="button"
                                  className="text-muted-foreground hover:text-foreground inline-flex cursor-pointer items-center gap-1 text-xs font-medium whitespace-nowrap transition-colors outline-none focus-visible:underline disabled:pointer-events-none disabled:opacity-40"
                                  disabled={confirmMutation.isPending}
                                  onClick={() =>
                                    setConfirmTarget({
                                      type: "clear",
                                      definition: def,
                                    })
                                  }
                                >
                                  <Icons.xCircle className="size-3.5" />
                                  清空值
                                </button>
                              ) : null}
                              <button
                                type="button"
                                className="text-destructive hover:text-destructive/80 inline-flex cursor-pointer items-center gap-1 text-xs font-medium whitespace-nowrap transition-colors outline-none focus-visible:underline disabled:pointer-events-none disabled:opacity-40"
                                aria-label={`删除 ${def.label}`}
                                title={
                                  usageCount > 0
                                    ? `已有 ${usageCount} 个账号使用，不能删除`
                                    : "删除属性配置"
                                }
                                disabled={
                                  usageCount > 0 || confirmMutation.isPending
                                }
                                onClick={() =>
                                  setConfirmTarget({
                                    type: "delete",
                                    definition: def,
                                  })
                                }
                              >
                                <Icons.trash className="size-3.5" />
                                删除
                              </button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </Card>
          )}
        </div>
      </div>

      {/* Create / Edit Dialog */}
      <Dialog
        open={formOpen}
        onOpenChange={(open) => {
          if (!open && !saveMutation.isPending) {
            setFormOpen(false);
            setEditingId(undefined);
          }
        }}
      >
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>
              {editingId ? "编辑属性定义" : "新建属性定义"}
            </DialogTitle>
            <DialogDescription className="sr-only">
              配置属性键名、展示名称、字段类型、候选选项与排序权重。
            </DialogDescription>
          </DialogHeader>

          <ValidatedForm form={form} id="attr-def-form" className="py-2">
            <FieldGroup className="gap-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <form.AppField name="label">
                  {(field) => (
                    <field.TextField
                      label="属性名称"
                      required
                      placeholder="例如 传说武器"
                    />
                  )}
                </form.AppField>
                <form.AppField name="attrKey">
                  {(field) => (
                    <field.TextField
                      label="属性键名"
                      help="系统用键名（attrKey）保存和读取属性值。账号使用该属性后，键名将锁定。"
                      required
                      disabled={identityLocked}
                      placeholder="例如 legendary_weapons"
                    />
                  )}
                </form.AppField>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <form.AppField name="type">
                  {(field) => (
                    <field.SelectField
                      label="字段类型"
                      required
                      help="数字类型可填写数值并设置单位，下拉类型只能从预设选项中选择。"
                      disabled={identityLocked}
                      options={[
                        { value: "number", label: "数字" },
                        { value: "select", label: "下拉选择" },
                      ]}
                    />
                  )}
                </form.AppField>
                <form.AppField name="enabled">
                  {(field) => (
                    <field.SelectField
                      label="启用状态"
                      required
                      help="停用后，新商品不再显示此属性。已有属性值的商品仍可查看和编辑该值。"
                      options={[
                        { value: "true", label: "启用" },
                        { value: "false", label: "停用" },
                      ]}
                    />
                  )}
                </form.AppField>
                <form.AppField name="sortOrder">
                  {(field) => (
                    <field.TextField
                      label="排序值"
                      required
                      help="数值越小，属性越靠前。"
                      type="number"
                      min={0}
                    />
                  )}
                </form.AppField>
              </div>

              <form.Subscribe selector={(state) => state.values.type}>
                {(currentType) =>
                  currentType === "number" ? (
                    <form.AppField name="unit">
                      {(field) => (
                        <field.TextField
                          label="数字单位（选填）"
                          placeholder="例如 把、个、级"
                        />
                      )}
                    </form.AppField>
                  ) : (
                    <form.Field name="options" mode="array">
                      {(field) => (
                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-medium">
                              下拉选项 <RequiredMark />
                            </span>
                            <Button
                              size="sm"
                              type="button"
                              variant="outline"
                              aria-invalid={
                                field.state.meta.isTouched &&
                                !field.state.value.length &&
                                !field.state.meta.isValid
                              }
                              aria-describedby={
                                !field.state.value.length
                                  ? "options-error"
                                  : undefined
                              }
                              onClick={() =>
                                field.pushValue({ label: "", value: "" })
                              }
                            >
                              <Icons.add className="size-3.5" />
                              添加选项
                            </Button>
                          </div>
                          {field.state.value.length === 0 ? (
                            field.state.meta.isTouched &&
                            !field.state.meta.isValid ? (
                              <FieldError id="options-error">
                                请至少添加一个选项
                              </FieldError>
                            ) : (
                              <p
                                id="options-error"
                                className="text-muted-foreground text-xs"
                              >
                                请至少添加一个选项。
                              </p>
                            )
                          ) : (
                            <div className="space-y-2">
                              {field.state.value.map((_, idx) => (
                                <div
                                  key={idx}
                                  className="flex items-start gap-2"
                                >
                                  <form.AppField name={`options[${idx}].label`}>
                                    {(subField) => (
                                      <subField.TextField
                                        label="显示名称"
                                        required
                                      />
                                    )}
                                  </form.AppField>
                                  <form.AppField name={`options[${idx}].value`}>
                                    {(subField) => (
                                      <subField.TextField
                                        label="存储值"
                                        required
                                      />
                                    )}
                                  </form.AppField>
                                  <Button
                                    size="icon-sm"
                                    type="button"
                                    variant="ghost"
                                    className="mt-6"
                                    aria-label="移除选项"
                                    onClick={() => field.removeValue(idx)}
                                  >
                                    <Icons.trash className="text-destructive size-4" />
                                  </Button>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </form.Field>
                  )
                }
              </form.Subscribe>

              {identityLocked ? (
                <p className="text-muted-foreground text-xs">
                  已有 {editingDefinition?.usageCount}{" "}
                  个账号正在使用该属性，键名与字段类型已锁定。
                </p>
              ) : null}
            </FieldGroup>
          </ValidatedForm>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={saveMutation.isPending}
              onClick={() => {
                setFormOpen(false);
                setEditingId(undefined);
              }}
            >
              取消
            </Button>
            <form.AppForm>
              <form.SubmitButton form="attr-def-form">
                保存配置
              </form.SubmitButton>
            </form.AppForm>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertModal
        isOpen={Boolean(confirmTarget)}
        loading={confirmMutation.isPending}
        title={confirmTarget?.type === "clear" ? "清空属性值" : "删除属性配置"}
        description={
          confirmTarget?.type === "clear"
            ? `确认从 ${confirmTarget.definition.usageCount ?? 0} 个账号中清空「${confirmTarget.definition.label}」？`
            : `确认删除「${confirmTarget?.definition.label ?? ""}」？删除后该属性将不再出现。`
        }
        confirmLabel={confirmTarget?.type === "clear" ? "清空值" : "删除"}
        onClose={() => setConfirmTarget(null)}
        onConfirm={() => {
          if (confirmTarget) confirmMutation.mutate(confirmTarget);
        }}
      />
    </PageContainer>
  );
}
