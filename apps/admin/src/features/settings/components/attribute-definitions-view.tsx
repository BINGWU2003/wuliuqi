'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  DEFAULT_GAME_KEY,
  type GameAttributeDefinition,
  type GameAttributeOption,
  type GameAttributeType
} from '@wuliuqi/types';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { CellTooltip } from '@/components/cell-tooltip';
import { Icons } from '@/components/icons';
import PageContainer from '@/components/layout/page-container';
import { AlertModal } from '@/components/modal/alert-modal';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import { Field, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { LoadingButton } from '@/components/ui/loading-button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/ui/table';
import {
  clearAttributeDefinitionValues,
  createAttributeDefinition,
  deleteAttributeDefinition,
  fetchAttributeDefinitions,
  updateAttributeDefinition
} from '@/lib/client-api';
import { errorMessage } from '@/lib/feedback';
import { cn } from '@/lib/utils';

type AttributeFormState = {
  id?: number;
  attrKey: string;
  label: string;
  type: GameAttributeType;
  unit: string;
  enabled: 'true' | 'false';
  sortOrder: number;
  options: GameAttributeOption[];
};

const EMPTY_FORM: AttributeFormState = {
  attrKey: '',
  label: '',
  type: 'number',
  unit: '个',
  enabled: 'true',
  sortOrder: 0,
  options: []
};

function getOptionSummary(definition: GameAttributeDefinition) {
  if (definition.type === 'number') {
    return definition.unit ? `单位：${definition.unit}` : '无单位';
  }
  return definition.options.length > 0
    ? definition.options.map((o) => o.label).join('、')
    : '无选项';
}

export function AttributeDefinitionsView() {
  const queryClient = useQueryClient();
  const gameKey = DEFAULT_GAME_KEY;

  const [form, setForm] = useState<AttributeFormState>(EMPTY_FORM);
  const [formOpen, setFormOpen] = useState(false);
  const [confirmTarget, setConfirmTarget] = useState<{
    type: 'clear' | 'delete';
    definition: GameAttributeDefinition;
  } | null>(null);

  const definitionsQuery = useQuery({
    queryKey: ['attribute-definitions', gameKey],
    queryFn: () => fetchAttributeDefinitions(gameKey)
  });

  const definitions = useMemo(() => definitionsQuery.data ?? [], [definitionsQuery.data]);
  const sortedDefinitions = useMemo(
    () => [...definitions].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id),
    [definitions]
  );

  const editingDefinition = useMemo(
    () => (form.id === undefined ? undefined : definitions.find((d) => d.id === form.id)),
    [definitions, form.id]
  );
  const identityLocked = (editingDefinition?.usageCount ?? 0) > 0;

  const invalidate = () =>
    void queryClient.invalidateQueries({ queryKey: ['attribute-definitions'] });

  const saveMutation = useMutation({
    mutationFn: async () => {
      const options =
        form.type === 'select'
          ? form.options
              .map((opt) => ({ label: opt.label.trim(), value: opt.value.trim() }))
              .filter((opt) => opt.label && opt.value)
          : [];
      const payload = {
        gameKey,
        attrKey: form.attrKey.trim(),
        label: form.label.trim(),
        type: form.type,
        unit: form.type === 'number' ? form.unit.trim() || undefined : undefined,
        options,
        enabled: form.enabled === 'true',
        sortOrder: form.sortOrder
      };
      return form.id ? updateAttributeDefinition(form.id, payload) : createAttributeDefinition(payload);
    },
    onSuccess: () => {
      toast.success(form.id ? '属性配置已保存' : '属性配置已创建');
      setFormOpen(false);
      setForm(EMPTY_FORM);
      invalidate();
    },
    onError: (err) => toast.error(errorMessage(err, '保存属性配置失败'))
  });

  const confirmMutation = useMutation({
    mutationFn: async (target: { type: 'clear' | 'delete'; definition: GameAttributeDefinition }) => {
      if (target.type === 'clear') {
        const result = await clearAttributeDefinitionValues(target.definition.id);
        return `已清空 ${result.clearedCount} 个账号的属性值`;
      }
      await deleteAttributeDefinition(target.definition.id);
      return '属性配置已删除';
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
          confirmTarget?.type === 'clear' ? '清空属性值失败' : '删除属性配置失败'
        )
      )
  });

  function openCreate() {
    setForm(EMPTY_FORM);
    setFormOpen(true);
  }

  function openEdit(def: GameAttributeDefinition) {
    setForm({
      id: def.id,
      attrKey: def.attrKey,
      label: def.label,
      type: def.type,
      unit: def.unit ?? '',
      enabled: def.enabled ? 'true' : 'false',
      sortOrder: def.sortOrder,
      options: def.options.length > 0 ? def.options : []
    });
    setFormOpen(true);
  }

  return (
    <PageContainer
      pageTitle='属性定义'
      pageDescription={`共 ${definitions.length} 个 CODM 自定义属性，用于账号表单与商城筛选。`}
      pageHeaderAction={
        <>
          <Button
            variant='outline'
            disabled={definitionsQuery.isFetching}
            onClick={() => void definitionsQuery.refetch()}
          >
            <Icons.refresh className={cn('size-4', definitionsQuery.isFetching && 'animate-spin')} />
            刷新
          </Button>
          <Button onClick={openCreate}>
            <Icons.add className='size-4' />
            新建属性
          </Button>
        </>
      }
    >
      <div className='space-y-4'>
        {/* Mobile Cards */}
        <div className='grid gap-3 lg:hidden'>
          {definitionsQuery.isLoading ? (
            Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className='h-36 w-full rounded-xl' />
            ))
          ) : sortedDefinitions.length === 0 ? (
            <Card className='shadow-none'>
              <CardContent className='text-muted-foreground py-10 text-center text-sm'>
                暂无属性配置
              </CardContent>
            </Card>
          ) : (
            sortedDefinitions.map((def) => {
              const usageCount = def.usageCount ?? 0;
              return (
                <Card key={def.id} className='py-0 shadow-none'>
                  <CardContent className='space-y-3 p-4'>
                    <div className='flex items-start justify-between gap-2'>
                      <div>
                        <div className='font-medium'>{def.label}</div>
                        <div className='text-muted-foreground font-mono text-xs'>{def.attrKey}</div>
                      </div>
                      <Badge variant={def.enabled ? 'default' : 'secondary'}>
                        {def.enabled ? '启用' : '停用'}
                      </Badge>
                    </div>
                    <div className='text-muted-foreground flex flex-wrap gap-3 text-xs'>
                      <span>类型：{def.type === 'number' ? '数字' : '下拉'}</span>
                      <span>使用账号：{usageCount}</span>
                      <span>排序：{def.sortOrder}</span>
                    </div>
                    <p className='bg-muted/50 rounded-md px-2.5 py-1.5 text-xs'>
                      {getOptionSummary(def)}
                    </p>
                    <div className='border-border flex gap-2 border-t pt-2.5'>
                      <Button
                        size='sm'
                        variant='outline'
                        className='flex-1'
                        onClick={() => openEdit(def)}
                      >
                        编辑
                      </Button>
                      <Button
                        size='sm'
                        variant='outline'
                        disabled={usageCount === 0 || confirmMutation.isPending}
                        onClick={() => setConfirmTarget({ type: 'clear', definition: def })}
                      >
                        清空值
                      </Button>
                      <Button
                        size='icon-sm'
                        variant='ghost'
                        disabled={usageCount > 0 || confirmMutation.isPending}
                        onClick={() => setConfirmTarget({ type: 'delete', definition: def })}
                      >
                        <Icons.trash className='text-destructive size-4' />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })
          )}
        </div>

        {/* Desktop Table */}
        <Card className='hidden overflow-hidden py-0 shadow-none lg:block'>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>属性</TableHead>
                <TableHead>类型</TableHead>
                <TableHead>选项 / 单位</TableHead>
                <TableHead>状态</TableHead>
                <TableHead>使用账号</TableHead>
                <TableHead>排序</TableHead>
                <TableHead className='text-right'>操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {definitionsQuery.isLoading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i}>
                    {Array.from({ length: 7 }).map((__, j) => (
                      <TableCell key={j}>
                        <Skeleton className='h-4 w-20' />
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              ) : sortedDefinitions.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className='text-muted-foreground py-10 text-center'>
                    暂无属性配置
                  </TableCell>
                </TableRow>
              ) : (
                sortedDefinitions.map((def) => {
                  const usageCount = def.usageCount ?? 0;
                  return (
                    <TableRow key={def.id}>
                      <TableCell className='max-w-52'>
                        <CellTooltip text={def.label} className='font-medium' />
                        <div className='text-muted-foreground font-mono text-xs'>{def.attrKey}</div>
                      </TableCell>
                      <TableCell>{def.type === 'number' ? '数字' : '下拉'}</TableCell>
                      <TableCell className='max-w-72'>
                        {def.type === 'number' ? (
                          <span className='text-muted-foreground text-sm'>
                            {getOptionSummary(def)}
                          </span>
                        ) : (
                          <div className='flex flex-wrap gap-1'>
                            {def.options.slice(0, 4).map((opt) => (
                              <Badge key={opt.value} variant='secondary' className='font-normal'>
                                {opt.label}
                              </Badge>
                            ))}
                            {def.options.length > 4 ? (
                              <Badge variant='outline'>+{def.options.length - 4}</Badge>
                            ) : null}
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant={def.enabled ? 'default' : 'secondary'}>
                          {def.enabled ? '启用' : '停用'}
                        </Badge>
                      </TableCell>
                      <TableCell className='tabular-nums'>{usageCount}</TableCell>
                      <TableCell className='tabular-nums'>{def.sortOrder}</TableCell>
                      <TableCell className='text-right'>
                        <div className='flex justify-end gap-1'>
                          <Button size='sm' variant='ghost' onClick={() => openEdit(def)}>
                            <Icons.edit className='size-4' />
                            编辑
                          </Button>
                          {usageCount > 0 ? (
                            <Button
                              size='sm'
                              variant='ghost'
                              disabled={confirmMutation.isPending}
                              onClick={() => setConfirmTarget({ type: 'clear', definition: def })}
                            >
                              清空值
                            </Button>
                          ) : null}
                          <Button
                            size='icon-sm'
                            variant='ghost'
                            aria-label={`删除 ${def.label}`}
                            title={
                              usageCount > 0
                                ? `已有 ${usageCount} 个账号使用，不能删除`
                                : '删除属性配置'
                            }
                            disabled={usageCount > 0 || confirmMutation.isPending}
                            onClick={() => setConfirmTarget({ type: 'delete', definition: def })}
                          >
                            <Icons.trash className='text-destructive size-4' />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </Card>
      </div>

      {/* Create / Edit Dialog */}
      <Dialog
        open={formOpen}
        onOpenChange={(open) => {
          if (!open && !saveMutation.isPending) {
            setFormOpen(false);
            setForm(EMPTY_FORM);
          }
        }}
      >
        <DialogContent className='max-h-[90dvh] overflow-y-auto sm:max-w-xl'>
          <DialogHeader>
            <DialogTitle>{form.id ? '编辑属性定义' : '新建属性定义'}</DialogTitle>
            <DialogDescription>
              配置属性键名、展示名称、字段类型、候选选项与排序权重。
            </DialogDescription>
          </DialogHeader>

          <form
            id='attr-def-form'
            className='space-y-4 py-2'
            onSubmit={(e) => {
              e.preventDefault();
              if (!saveMutation.isPending) saveMutation.mutate();
            }}
          >
            <div className='grid gap-3 sm:grid-cols-2'>
              <Field>
                <FieldLabel htmlFor='attr-label'>属性名称</FieldLabel>
                <Input
                  id='attr-label'
                  required
                  placeholder='例如 传说武器'
                  value={form.label}
                  onChange={(e) => setForm((p) => ({ ...p, label: e.target.value }))}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor='attr-key'>属性键名（attrKey）</FieldLabel>
                <Input
                  id='attr-key'
                  required
                  disabled={identityLocked}
                  placeholder='例如 legendary_weapons'
                  value={form.attrKey}
                  onChange={(e) => setForm((p) => ({ ...p, attrKey: e.target.value }))}
                />
              </Field>
            </div>

            <div className='grid gap-3 sm:grid-cols-3'>
              <Field>
                <FieldLabel>字段类型</FieldLabel>
                <Select
                  disabled={identityLocked}
                  items={[
                    { value: 'number', label: '数字' },
                    { value: 'select', label: '下拉选择' }
                  ]}
                  value={form.type}
                  onValueChange={(val) => {
                    if (val === 'number' || val === 'select') {
                      setForm((p) => ({ ...p, type: val }));
                    }
                  }}
                >
                  <SelectTrigger className='w-full'>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value='number'>数字</SelectItem>
                    <SelectItem value='select'>下拉选择</SelectItem>
                  </SelectContent>
                </Select>
              </Field>

              <Field>
                <FieldLabel>启用状态</FieldLabel>
                <Select
                  items={[
                    { value: 'true', label: '启用' },
                    { value: 'false', label: '停用' }
                  ]}
                  value={form.enabled}
                  onValueChange={(val) => {
                    if (val === 'true' || val === 'false') {
                      setForm((p) => ({ ...p, enabled: val }));
                    }
                  }}
                >
                  <SelectTrigger className='w-full'>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value='true'>启用</SelectItem>
                    <SelectItem value='false'>停用</SelectItem>
                  </SelectContent>
                </Select>
              </Field>

              <Field>
                <FieldLabel htmlFor='attr-sort'>排序值</FieldLabel>
                <Input
                  id='attr-sort'
                  type='number'
                  min={0}
                  value={form.sortOrder}
                  onChange={(e) => setForm((p) => ({ ...p, sortOrder: Number(e.target.value) }))}
                />
              </Field>
            </div>

            {form.type === 'number' ? (
              <Field>
                <FieldLabel htmlFor='attr-unit'>数字单位（选填）</FieldLabel>
                <Input
                  id='attr-unit'
                  placeholder='例如 把、个、级'
                  value={form.unit}
                  onChange={(e) => setForm((p) => ({ ...p, unit: e.target.value }))}
                />
              </Field>
            ) : (
              <div className='space-y-2.5'>
                <div className='flex items-center justify-between'>
                  <span className='text-sm font-medium'>下拉选项</span>
                  <Button
                    size='sm'
                    type='button'
                    variant='outline'
                    onClick={() =>
                      setForm((p) => ({ ...p, options: [...p.options, { label: '', value: '' }] }))
                    }
                  >
                    <Icons.add className='size-3.5' />
                    添加选项
                  </Button>
                </div>
                {form.options.length === 0 ? (
                  <p className='text-muted-foreground text-xs'>请至少添加一个选项。</p>
                ) : (
                  <div className='space-y-2'>
                    {form.options.map((opt, idx) => (
                      <div key={idx} className='flex items-center gap-2'>
                        <Input
                          placeholder='显示名称'
                          value={opt.label}
                          onChange={(e) =>
                            setForm((p) => ({
                              ...p,
                              options: p.options.map((item, i) =>
                                i === idx ? { ...item, label: e.target.value } : item
                              )
                            }))
                          }
                        />
                        <Input
                          placeholder='存储值'
                          value={opt.value}
                          onChange={(e) =>
                            setForm((p) => ({
                              ...p,
                              options: p.options.map((item, i) =>
                                i === idx ? { ...item, value: e.target.value } : item
                              )
                            }))
                          }
                        />
                        <Button
                          size='icon-sm'
                          type='button'
                          variant='ghost'
                          aria-label='移除选项'
                          onClick={() =>
                            setForm((p) => ({
                              ...p,
                              options: p.options.filter((_, i) => i !== idx)
                            }))
                          }
                        >
                          <Icons.trash className='text-destructive size-4' />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {identityLocked ? (
              <p className='text-muted-foreground text-xs'>
                已有 {editingDefinition?.usageCount} 个账号正在使用该属性，键名与字段类型已锁定。
              </p>
            ) : null}
          </form>

          <DialogFooter>
            <Button
              type='button'
              variant='outline'
              disabled={saveMutation.isPending}
              onClick={() => {
                setFormOpen(false);
                setForm(EMPTY_FORM);
              }}
            >
              取消
            </Button>
            <LoadingButton form='attr-def-form' loading={saveMutation.isPending} type='submit'>
              保存配置
            </LoadingButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertModal
        isOpen={Boolean(confirmTarget)}
        loading={confirmMutation.isPending}
        title={confirmTarget?.type === 'clear' ? '清空属性值' : '删除属性配置'}
        description={
          confirmTarget?.type === 'clear'
            ? `确认从 ${confirmTarget.definition.usageCount ?? 0} 个账号中清空「${confirmTarget.definition.label}」？`
            : `确认删除「${confirmTarget?.definition.label ?? ''}」？删除后该属性将不再出现。`
        }
        confirmLabel={confirmTarget?.type === 'clear' ? '清空值' : '删除'}
        onClose={() => setConfirmTarget(null)}
        onConfirm={() => {
          if (confirmTarget) confirmMutation.mutate(confirmTarget);
        }}
      />
    </PageContainer>
  );
}
