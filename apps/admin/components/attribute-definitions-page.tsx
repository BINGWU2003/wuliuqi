"use client";

import { DEFAULT_GAME_KEY, GAME_KEY } from "@wuliuqi/types";
import type {
  GameAttributeDefinition,
  GameAttributeOption,
  GameAttributeType,
  GameKey,
} from "@wuliuqi/types";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@wuliuqi/ui/components/alert-dialog";
import { Badge } from "@wuliuqi/ui/components/badge";
import { Button } from "@wuliuqi/ui/components/button";
import { Input } from "@wuliuqi/ui/components/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@wuliuqi/ui/components/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@wuliuqi/ui/components/sheet";
import { Skeleton } from "@wuliuqi/ui/components/skeleton";
import { Spinner } from "@wuliuqi/ui/components/spinner";
import { toast } from "@wuliuqi/ui/components/sonner";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@wuliuqi/ui/components/table";
import { preventOutsideDismiss } from "@wuliuqi/ui/lib/modal-interactions";
import {
  AlertTriangle,
  Edit,
  Eraser,
  Gamepad2,
  Plus,
  RefreshCw,
  Save,
  SlidersHorizontal,
  Swords,
  Trash2,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CellTooltip,
  TABLE_ACTION_CELL_CLASS,
  TABLE_ACTION_HEAD_CLASS,
} from "@/components/cell-tooltip";
import { LoadingButton } from "@/components/loading-button";
import { StudioStatusBadge } from "@/components/status-badge";
import {
  CopyableText,
  StudioEmptyState,
  StudioPageHeader,
  StudioSegmentedControl,
} from "@/components/studio-primitives";
import {
  clearAttributeDefinitionValues,
  createAttributeDefinition,
  deleteAttributeDefinition,
  fetchAttributeDefinitions,
  updateAttributeDefinition,
} from "@/lib/client-api";
import { errorMessage } from "@/lib/feedback";

type AttributeFormState = {
  id?: number;
  attrKey: string;
  label: string;
  type: GameAttributeType;
  unit: string;
  enabled: "true" | "false";
  sortOrder: number;
  options: GameAttributeOption[];
};

type AttributeConfirmTarget = {
  type: "clear" | "delete";
  definition: GameAttributeDefinition;
};

type AttributeDefinitionFormProps = {
  form: AttributeFormState;
  identityLocked: boolean;
  saving: boolean;
  addOption: () => void;
  onCancel: () => void;
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void;
  removeOption: (index: number) => void;
  updateForm: (patch: Partial<AttributeFormState>) => void;
  updateOption: (index: number, patch: Partial<GameAttributeOption>) => void;
};

const emptyForm: AttributeFormState = {
  attrKey: "",
  label: "",
  type: "number",
  unit: "个",
  enabled: "true",
  sortOrder: 0,
  options: [],
};

const gameOptions: Array<{
  label: string;
  value: GameKey;
  icon: typeof Gamepad2;
}> = [
  { label: "CODM", value: GAME_KEY.codm, icon: Gamepad2 },
  { label: "三国杀", value: GAME_KEY.sanguosha, icon: Swords },
];

export function AttributeDefinitionsPage() {
  const [gameKey, setGameKey] = useState<GameKey>(DEFAULT_GAME_KEY);
  const [definitions, setDefinitions] = useState<GameAttributeDefinition[]>([]);
  const [form, setForm] = useState<AttributeFormState>(emptyForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [confirmTarget, setConfirmTarget] =
    useState<AttributeConfirmTarget | null>(null);
  const [confirmPending, setConfirmPending] = useState(false);

  const sortedDefinitions = useMemo(
    () =>
      [...definitions].sort(
        (first, second) =>
          first.sortOrder - second.sortOrder || first.id - second.id,
      ),
    [definitions],
  );
  const editingDefinition = useMemo(
    () =>
      form.id === undefined
        ? undefined
        : definitions.find((definition) => definition.id === form.id),
    [definitions, form.id],
  );
  const identityLocked = (editingDefinition?.usageCount ?? 0) > 0;
  const gameLabel =
    gameOptions.find((game) => game.value === gameKey)?.label ?? "CODM";

  const loadDefinitions = useCallback(async () => {
    setLoading(true);

    try {
      setDefinitions(await fetchAttributeDefinitions(gameKey));
    } catch (loadError) {
      toast.error(errorMessage(loadError, "加载属性配置失败"));
    } finally {
      setLoading(false);
    }
  }, [gameKey]);

  useEffect(() => {
    void loadDefinitions();
  }, [loadDefinitions]);

  function updateForm(patch: Partial<AttributeFormState>) {
    setForm((current) => ({ ...current, ...patch }));
  }

  function resetForm() {
    setForm(emptyForm);
  }

  function openCreateForm() {
    resetForm();
    setFormOpen(true);
  }

  function editDefinition(definition: GameAttributeDefinition) {
    setForm({
      id: definition.id,
      attrKey: definition.attrKey,
      label: definition.label,
      type: definition.type,
      unit: definition.unit ?? "",
      enabled: definition.enabled ? "true" : "false",
      sortOrder: definition.sortOrder,
      options: definition.options.length > 0 ? definition.options : [],
    });
    setFormOpen(true);
  }

  function closeForm() {
    if (saving) {
      return;
    }

    setFormOpen(false);
    resetForm();
  }

  function handleFormOpenChange(open: boolean) {
    if (open) {
      setFormOpen(true);
      return;
    }

    closeForm();
  }

  function updateOption(index: number, patch: Partial<GameAttributeOption>) {
    setForm((current) => ({
      ...current,
      options: current.options.map((option, optionIndex) =>
        optionIndex === index ? { ...option, ...patch } : option,
      ),
    }));
  }

  function addOption() {
    setForm((current) => ({
      ...current,
      options: [...current.options, { label: "", value: "" }],
    }));
  }

  function removeOption(index: number) {
    setForm((current) => ({
      ...current,
      options: current.options.filter(
        (_, optionIndex) => optionIndex !== index,
      ),
    }));
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (saving) {
      return;
    }

    setSaving(true);

    const options =
      form.type === "select"
        ? form.options
            .map((option) => ({
              label: option.label.trim(),
              value: option.value.trim(),
            }))
            .filter((option) => option.label && option.value)
        : [];
    const payload = {
      gameKey,
      attrKey: form.attrKey.trim(),
      label: form.label.trim(),
      type: form.type,
      unit: form.type === "number" ? form.unit.trim() || undefined : undefined,
      options,
      enabled: form.enabled === "true",
      sortOrder: form.sortOrder,
    };

    try {
      if (form.id) {
        await updateAttributeDefinition(form.id, payload);
      } else {
        await createAttributeDefinition(payload);
      }

      toast.success(form.id ? "属性配置已保存" : "属性配置已创建");
      resetForm();
      setFormOpen(false);
      await loadDefinitions();
    } catch (submitError) {
      toast.error(errorMessage(submitError, "保存属性配置失败"));
    } finally {
      setSaving(false);
    }
  }

  async function confirmAttributeAction() {
    if (!confirmTarget || confirmPending) {
      return;
    }

    setConfirmPending(true);

    try {
      if (confirmTarget.type === "clear") {
        const result = await clearAttributeDefinitionValues(
          confirmTarget.definition.id,
        );

        toast.success(`已清空 ${result.clearedCount} 个账号的属性值`);
      } else {
        await deleteAttributeDefinition(confirmTarget.definition.id);

        if (form.id === confirmTarget.definition.id) {
          resetForm();
          setFormOpen(false);
        }

        toast.success("属性配置已删除");
      }

      setConfirmTarget(null);
      await loadDefinitions();
    } catch (actionError) {
      toast.error(
        errorMessage(
          actionError,
          confirmTarget.type === "clear"
            ? "清空属性值失败"
            : "删除属性配置失败",
        ),
      );
    } finally {
      setConfirmPending(false);
    }
  }

  const confirmUsageCount = confirmTarget?.definition.usageCount ?? 0;

  return (
    <div className="space-y-4">
      <StudioPageHeader
        actions={
          <Button
            disabled={loading}
            size="sm"
            type="button"
            variant="brand"
            onClick={openCreateForm}
          >
            <Plus className="size-3.5" />
            新建属性
          </Button>
        }
        badge={
          <span className="inline-flex h-5 items-center rounded-sm border border-border bg-surface-subtle px-1.5 font-mono text-[11px] tabular-nums text-muted-foreground">
            {definitions.length} 项
          </span>
        }
        description="按游戏定义账号结构化属性字段、选项集合与展示排序"
        title="属性定义"
      />

      <div className="overflow-hidden rounded-md border border-border bg-card">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface-subtle/40 px-3 py-2.5">
          <StudioSegmentedControl
            ariaLabel="选择游戏"
            options={gameOptions}
            value={gameKey}
            onChange={(nextGame) => {
              setGameKey(nextGame);
              resetForm();
              setFormOpen(false);
            }}
          />
          <LoadingButton
            className="h-8 text-xs text-muted-foreground hover:text-foreground"
            loading={loading}
            loadingLabel="刷新中..."
            size="sm"
            type="button"
            variant="outline"
            onClick={() => void loadDefinitions()}
          >
            <RefreshCw className="size-3.5" />
            刷新
          </LoadingButton>
        </div>

        {/* Mobile Cards */}
        <div className="divide-y divide-border lg:hidden">
          {loading ? <MobileAttributeSkeletonCards /> : null}
          {!loading && sortedDefinitions.length === 0 ? (
            <StudioEmptyState
              icon={SlidersHorizontal}
              title={`暂无 ${gameLabel} 属性配置`}
            />
          ) : null}
          {!loading
            ? sortedDefinitions.map((definition) => (
                <MobileAttributeCard
                  confirmPending={confirmPending}
                  definition={definition}
                  key={definition.id}
                  onClear={() =>
                    setConfirmTarget({ type: "clear", definition })
                  }
                  onDelete={() =>
                    setConfirmTarget({ type: "delete", definition })
                  }
                  onEdit={() => editDefinition(definition)}
                />
              ))
            : null}
        </div>

        {/* Desktop Table */}
        <div className="studio-scrollbar hidden overflow-auto lg:block">
          <Table className="min-w-[1060px]">
            <TableHeader>
              <TableRow className="bg-surface-subtle hover:bg-surface-subtle">
                <TableHead className="h-9 min-w-56 text-[11px] font-medium normal-case whitespace-nowrap">
                  属性
                </TableHead>
                <TableHead className="h-9 min-w-24 text-[11px] font-medium normal-case whitespace-nowrap">
                  类型
                </TableHead>
                <TableHead className="h-9 min-w-72 text-[11px] font-medium normal-case whitespace-nowrap">
                  选项 / 单位
                </TableHead>
                <TableHead className="h-9 min-w-24 text-[11px] font-medium normal-case whitespace-nowrap">
                  状态
                </TableHead>
                <TableHead className="h-9 min-w-24 text-right text-[11px] font-medium normal-case whitespace-nowrap">
                  使用账号
                </TableHead>
                <TableHead className="h-9 min-w-20 text-right text-[11px] font-medium normal-case whitespace-nowrap">
                  排序
                </TableHead>
                <TableHead
                  className={`${TABLE_ACTION_HEAD_CLASS} h-9 text-[11px] font-medium normal-case`}
                >
                  操作
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? <AttributeSkeletonRows /> : null}
              {!loading && sortedDefinitions.length === 0 ? (
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={7}>
                    <StudioEmptyState
                      icon={SlidersHorizontal}
                      title={`暂无 ${gameLabel} 属性配置`}
                    />
                  </TableCell>
                </TableRow>
              ) : null}
              {!loading
                ? sortedDefinitions.map((definition) => {
                    const optionSummary =
                      getAttributeDefinitionOptionSummary(definition);
                    const usageCount = definition.usageCount ?? 0;

                    return (
                      <TableRow
                        className="group/row hover:bg-surface-hover/70"
                        key={definition.id}
                      >
                        <TableCell className="max-w-56 py-2">
                          <CellTooltip
                            className="text-[13px] font-medium text-foreground"
                            content={definition.label}
                          >
                            {definition.label}
                          </CellTooltip>
                          <div className="mt-0.5">
                            <CopyableText
                              className="text-[11px] text-muted-foreground"
                              label="属性标识"
                              value={definition.attrKey}
                            />
                          </div>
                        </TableCell>
                        <TableCell className="py-2 whitespace-nowrap">
                          <Badge
                            className="rounded-sm border-border bg-surface-subtle text-[11px] font-normal text-muted-foreground"
                            variant="outline"
                          >
                            {definition.type === "number" ? "数字" : "下拉"}
                          </Badge>
                        </TableCell>
                        <TableCell className="max-w-72 py-2 text-xs">
                          {definition.type === "number" ? (
                            <CellTooltip
                              className="text-muted-foreground"
                              content={optionSummary}
                            >
                              {optionSummary}
                            </CellTooltip>
                          ) : (
                            <CellTooltip asChild content={optionSummary}>
                              <div className="flex max-w-72 flex-nowrap gap-1 overflow-hidden">
                                {definition.options.length > 0 ? (
                                  definition.options.map((option) => (
                                    <Badge
                                      className="shrink-0 rounded-sm border-border bg-surface-subtle px-1.5 py-0 text-[11px] font-normal text-foreground"
                                      key={option.value}
                                      variant="outline"
                                    >
                                      {option.label}
                                    </Badge>
                                  ))
                                ) : (
                                  <span className="font-mono text-muted-foreground/60">
                                    —
                                  </span>
                                )}
                              </div>
                            </CellTooltip>
                          )}
                        </TableCell>
                        <TableCell className="py-2">
                          <StudioStatusBadge
                            tone={definition.enabled ? "emerald" : "neutral"}
                          >
                            {definition.enabled ? "启用" : "停用"}
                          </StudioStatusBadge>
                        </TableCell>
                        <TableCell className="py-2 text-right font-mono text-xs tabular-nums text-muted-foreground whitespace-nowrap">
                          <CellTooltip content={`${usageCount} 个账号`}>
                            {usageCount}
                          </CellTooltip>
                        </TableCell>
                        <TableCell className="py-2 text-right font-mono text-xs tabular-nums text-muted-foreground whitespace-nowrap">
                          <CellTooltip content={definition.sortOrder}>
                            {definition.sortOrder}
                          </CellTooltip>
                        </TableCell>
                        <TableCell className={`${TABLE_ACTION_CELL_CLASS} py-2`}>
                          <div className="flex justify-end gap-1">
                            <Button
                              className="h-7 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
                              size="xs"
                              type="button"
                              variant="ghost"
                              onClick={() => editDefinition(definition)}
                            >
                              <Edit className="size-3.5" />
                              编辑
                            </Button>
                            {usageCount > 0 ? (
                              <Button
                                className="h-7 gap-1 px-2 text-xs text-muted-foreground hover:text-amber-600 dark:hover:text-amber-400"
                                disabled={confirmPending}
                                size="xs"
                                title={`清空 ${usageCount} 个账号中的该属性值`}
                                type="button"
                                variant="ghost"
                                onClick={() =>
                                  setConfirmTarget({
                                    type: "clear",
                                    definition,
                                  })
                                }
                              >
                                <Eraser className="size-3.5" />
                                清空值
                              </Button>
                            ) : null}
                            <Button
                              aria-label={`删除属性 ${definition.label}`}
                              className="size-7 p-0 text-muted-foreground hover:text-destructive"
                              disabled={usageCount > 0 || confirmPending}
                              size="icon-sm"
                              title={
                                usageCount > 0
                                  ? `已有 ${usageCount} 个账号使用该属性，不能删除`
                                  : "删除属性配置"
                              }
                              type="button"
                              variant="ghost"
                              onClick={() =>
                                setConfirmTarget({
                                  type: "delete",
                                  definition,
                                })
                              }
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })
                : null}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* Right Slide-Over Sheet Drawer */}
      <Sheet open={formOpen} onOpenChange={handleFormOpenChange}>
        <SheetContent
          className="flex h-[100dvh] w-full max-w-none flex-col gap-0 border-l border-border bg-background p-0 sm:max-w-lg"
          side="right"
          onFocusOutside={preventOutsideDismiss}
          onInteractOutside={preventOutsideDismiss}
          onPointerDownOutside={preventOutsideDismiss}
        >
          <div className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-border bg-sidebar px-4 sm:px-5">
            <div className="flex min-w-0 items-center gap-2">
              <SheetTitle className="truncate text-sm font-medium text-foreground">
                {form.id ? "编辑属性" : "新建属性"}
              </SheetTitle>
              <Badge
                className="rounded-sm border-border bg-surface-subtle font-mono text-[11px] font-normal text-muted-foreground"
                variant="outline"
              >
                {gameLabel}
              </Badge>
            </div>
            <SheetDescription className="sr-only">
              配置当前游戏的属性名称、类型、选项、状态和排序。
            </SheetDescription>
            <Button
              aria-label="关闭属性编辑"
              className="size-8 text-muted-foreground hover:text-foreground"
              disabled={saving}
              size="icon-sm"
              title={saving ? "保存中，暂不能关闭" : "关闭属性编辑"}
              type="button"
              variant="ghost"
              onClick={closeForm}
            >
              <X className="size-4" />
            </Button>
          </div>

          <AttributeDefinitionForm
            addOption={addOption}
            form={form}
            identityLocked={identityLocked}
            removeOption={removeOption}
            saving={saving}
            updateForm={updateForm}
            updateOption={updateOption}
            onCancel={closeForm}
            onSubmit={handleSubmit}
          />
        </SheetContent>
      </Sheet>

      <AlertDialog
        open={confirmTarget !== null}
        onOpenChange={(open) => {
          if (!open && !confirmPending) {
            setConfirmTarget(null);
          }
        }}
      >
        <AlertDialogContent className="border-border bg-card">
          <AlertDialogHeader>
            <div className="flex items-center gap-2.5">
              <span className="grid size-8 shrink-0 place-items-center rounded-md border border-destructive/30 bg-destructive/10 text-destructive">
                <AlertTriangle className="size-4" />
              </span>
              <AlertDialogTitle className="text-base font-medium">
                {confirmTarget?.type === "clear" ? "清空属性值" : "删除属性配置"}
              </AlertDialogTitle>
            </div>
            <AlertDialogDescription className="text-xs leading-5">
              {confirmTarget?.type === "clear"
                ? `确认从 ${confirmUsageCount} 个账号中清空「${confirmTarget.definition.label}」？这会移除账号 attributes 中的 ${confirmTarget.definition.attrKey}。`
                : `确认删除「${confirmTarget?.definition.label ?? ""}」？删除后该属性不会再出现在配置、账号表单或详情中。`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={confirmPending}>取消</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90 focus-visible:ring-destructive/30"
              disabled={confirmPending}
              onClick={(event) => {
                event.preventDefault();
                void confirmAttributeAction();
              }}
            >
              {confirmPending ? <Spinner className="size-3.5" /> : null}
              {confirmPending
                ? confirmTarget?.type === "clear"
                  ? "清空中..."
                  : "删除中..."
                : "确认执行"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function MobileAttributeCard({
  confirmPending,
  definition,
  onClear,
  onDelete,
  onEdit,
}: {
  confirmPending: boolean;
  definition: GameAttributeDefinition;
  onClear: () => void;
  onDelete: () => void;
  onEdit: () => void;
}) {
  const optionSummary = getAttributeDefinitionOptionSummary(definition);
  const usageCount = definition.usageCount ?? 0;

  return (
    <div className="space-y-2.5 p-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="truncate text-sm font-medium text-foreground">
            {definition.label}
          </div>
          <CopyableText
            className="mt-0.5 text-[11px] text-muted-foreground"
            label="属性标识"
            value={definition.attrKey}
          />
        </div>
        <StudioStatusBadge tone={definition.enabled ? "emerald" : "neutral"}>
          {definition.enabled ? "启用" : "停用"}
        </StudioStatusBadge>
      </div>

      <div className="grid grid-cols-3 gap-2 text-xs">
        <AttributeSummaryItem
          label="类型"
          value={definition.type === "number" ? "数字" : "下拉"}
        />
        <AttributeSummaryItem label="使用" value={`${usageCount} 个`} />
        <AttributeSummaryItem label="排序" value={definition.sortOrder} />
      </div>

      <div className="rounded-sm border border-border bg-surface-subtle/50 px-2.5 py-2">
        <div className="text-[11px] font-medium text-muted-foreground">
          {definition.type === "number" ? "单位" : "选项"}
        </div>
        <div className="mt-0.5 line-clamp-2 text-xs text-foreground">
          {optionSummary}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-1.5 border-t border-border/70 pt-2.5">
        <Button size="sm" type="button" variant="outline" onClick={onEdit}>
          <Edit className="size-3.5" />
          编辑
        </Button>
        <Button
          disabled={usageCount === 0 || confirmPending}
          size="sm"
          title={
            usageCount > 0
              ? `清空 ${usageCount} 个账号中的该属性值`
              : "暂无账号使用该属性"
          }
          type="button"
          variant="outline"
          onClick={onClear}
        >
          <Eraser className="size-3.5" />
          清空
        </Button>
        <Button
          className="text-muted-foreground hover:text-destructive"
          disabled={usageCount > 0 || confirmPending}
          size="sm"
          title={
            usageCount > 0
              ? `已有 ${usageCount} 个账号使用该属性，不能删除`
              : "删除属性配置"
          }
          type="button"
          variant="ghost"
          onClick={onDelete}
        >
          <Trash2 className="size-3.5" />
          删除
        </Button>
      </div>
    </div>
  );
}

function AttributeSummaryItem({
  label,
  value,
}: {
  label: string;
  value: number | string;
}) {
  return (
    <div className="rounded-sm border border-border bg-surface-subtle/50 px-2 py-1.5">
      <div className="text-[11px] text-muted-foreground">{label}</div>
      <div className="mt-0.5 truncate font-mono text-xs font-medium tabular-nums text-foreground">
        {value}
      </div>
    </div>
  );
}

function MobileAttributeSkeletonCards() {
  return Array.from({ length: 3 }).map((_, index) => (
    <div className="space-y-2.5 p-3" key={index}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-2">
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="h-3 w-1/2" />
        </div>
        <Skeleton className="h-5 w-12 rounded-full" />
      </div>
      <div className="grid grid-cols-3 gap-2">
        <Skeleton className="h-11" />
        <Skeleton className="h-11" />
        <Skeleton className="h-11" />
      </div>
      <Skeleton className="h-12" />
      <div className="grid grid-cols-3 gap-2 border-t border-border/70 pt-2.5">
        <Skeleton className="h-8" />
        <Skeleton className="h-8" />
        <Skeleton className="h-8" />
      </div>
    </div>
  ));
}

function AttributeDefinitionForm({
  addOption,
  form,
  identityLocked,
  onCancel,
  onSubmit,
  removeOption,
  saving,
  updateForm,
  updateOption,
}: AttributeDefinitionFormProps) {
  return (
    <form className="flex min-h-0 flex-1 flex-col" onSubmit={onSubmit}>
      <div className="studio-scrollbar flex-1 space-y-3.5 overflow-y-auto p-4 sm:p-5">
        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-foreground">属性标识</span>
          <Input
            className="h-8 bg-card font-mono text-xs"
            disabled={identityLocked}
            placeholder="例如 mythic_guns"
            required
            title={
              identityLocked ? "该属性已被账号使用，不能修改属性标识" : undefined
            }
            value={form.attrKey}
            onChange={(event) => updateForm({ attrKey: event.target.value })}
          />
        </label>
        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-foreground">属性名称</span>
          <Input
            className="h-8 bg-card text-xs"
            placeholder="例如 神话枪"
            required
            value={form.label}
            onChange={(event) => updateForm({ label: event.target.value })}
          />
        </label>
        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-foreground">字段类型</span>
          <Select
            disabled={identityLocked}
            value={form.type}
            onValueChange={(value) =>
              updateForm({
                type: value === "select" ? "select" : "number",
              })
            }
          >
            <SelectTrigger className="h-8 bg-card text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="number">数字</SelectItem>
              <SelectItem value="select">下拉</SelectItem>
            </SelectContent>
          </Select>
        </label>
        {form.type === "number" ? (
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-foreground">单位</span>
            <Input
              className="h-8 bg-card text-xs"
              placeholder="例如 个 / 把"
              value={form.unit}
              onChange={(event) => updateForm({ unit: event.target.value })}
            />
          </label>
        ) : (
          <div className="space-y-2 rounded-md border border-border bg-card p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-foreground">
                下拉选项
              </span>
              <Button
                size="xs"
                type="button"
                variant="outline"
                onClick={addOption}
              >
                <Plus className="size-3.5" />
                添加
              </Button>
            </div>
            <div className="space-y-2">
              {form.options.map((option, index) => (
                <div
                  className="grid grid-cols-[1fr_1fr_auto] gap-1.5"
                  key={index}
                >
                  <Input
                    className="h-8 bg-background text-xs"
                    placeholder="显示名称"
                    value={option.label}
                    onChange={(event) =>
                      updateOption(index, { label: event.target.value })
                    }
                  />
                  <Input
                    className="h-8 bg-background font-mono text-xs"
                    placeholder="选项值"
                    value={option.value}
                    onChange={(event) =>
                      updateOption(index, { value: event.target.value })
                    }
                  />
                  <Button
                    aria-label="移除选项"
                    className="size-8 text-muted-foreground hover:text-destructive"
                    size="icon-sm"
                    title="移除选项"
                    type="button"
                    variant="ghost"
                    onClick={() => removeOption(index)}
                  >
                    <X className="size-3.5" />
                  </Button>
                </div>
              ))}
              {form.options.length === 0 ? (
                <Button
                  className="w-full text-xs"
                  size="sm"
                  type="button"
                  variant="outline"
                  onClick={addOption}
                >
                  <Plus className="size-3.5" />
                  添加首个选项
                </Button>
              ) : null}
            </div>
          </div>
        )}
        <div className="grid grid-cols-2 gap-3">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-foreground">状态</span>
            <Select
              value={form.enabled}
              onValueChange={(value) =>
                updateForm({
                  enabled: value === "false" ? "false" : "true",
                })
              }
            >
              <SelectTrigger className="h-8 bg-card text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="true">启用</SelectItem>
                <SelectItem value="false">停用</SelectItem>
              </SelectContent>
            </Select>
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-foreground">排序</span>
            <Input
              className="h-8 bg-card font-mono text-xs tabular-nums"
              min={0}
              type="number"
              value={form.sortOrder}
              onChange={(event) =>
                updateForm({ sortOrder: Number(event.target.value) })
              }
            />
          </label>
        </div>
      </div>

      <div className="flex shrink-0 items-center justify-end gap-2 border-t border-border bg-sidebar px-4 py-3 sm:px-5">
        <Button
          disabled={saving}
          size="sm"
          type="button"
          variant="outline"
          onClick={onCancel}
        >
          取消
        </Button>
        <Button disabled={saving} size="sm" type="submit" variant="brand">
          {saving ? (
            <Spinner className="size-3.5" />
          ) : (
            <Save className="size-3.5" />
          )}
          {saving ? "保存中..." : "保存属性"}
        </Button>
      </div>
    </form>
  );
}

function AttributeSkeletonRows() {
  return Array.from({ length: 4 }).map((_, index) => (
    <TableRow key={index}>
      <TableCell className="py-2.5">
        <div className="space-y-1.5">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-3 w-32" />
        </div>
      </TableCell>
      <TableCell className="py-2.5">
        <Skeleton className="h-5 w-12" />
      </TableCell>
      <TableCell className="py-2.5">
        <Skeleton className="h-4 w-32" />
      </TableCell>
      <TableCell className="py-2.5">
        <Skeleton className="h-5 w-14 rounded-full" />
      </TableCell>
      <TableCell className="py-2.5">
        <Skeleton className="ml-auto h-4 w-10" />
      </TableCell>
      <TableCell className="py-2.5">
        <Skeleton className="ml-auto h-4 w-10" />
      </TableCell>
      <TableCell className={`${TABLE_ACTION_CELL_CLASS} py-2.5`}>
        <div className="flex justify-end gap-1">
          <Skeleton className="h-7 w-14" />
          <Skeleton className="h-7 w-14" />
          <Skeleton className="h-7 w-7" />
        </div>
      </TableCell>
    </TableRow>
  ));
}

function getAttributeDefinitionOptionSummary(
  definition: GameAttributeDefinition,
) {
  if (definition.type === "number") {
    return definition.unit || "—";
  }

  return definition.options.map((option) => option.label).join("、") || "—";
}
