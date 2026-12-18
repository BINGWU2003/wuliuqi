'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { publicationOptions } from '@wuliuqi/domain';
import {
  ACCOUNT_STATUS,
  ACCOUNT_STATUS_LABELS,
  DEFAULT_GAME_KEY,
  EMAIL_BIND_STATUS,
  type AccountAttributePrimitive,
  type AccountAttributes,
  type AccountStatus,
  type AccountWritableStatus,
  type AdminEmail,
  type GameAttributeDefinition
} from '@wuliuqi/types';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Icons } from '@/components/icons';
import { ImageUploader } from '@/components/image-uploader';
import { RichTextEditor } from '@/components/rich-text-editor';
import { EmailStatusBadge } from '@/components/status-badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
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
  createAccount,
  fetchAccount,
  fetchAttributeDefinitions,
  fetchEmails,
  requestJson,
  updateAccount
} from '@/lib/client-api';
import { errorMessage } from '@/lib/feedback';
import { formatDate, formatPrice } from '@/lib/format';

type AccountFormState = {
  serialNumber: string;
  images: string[];
  attributes: AccountAttributes;
  price: number;
  costPrice: number;
  soldPrice: number;
  soldAt: string;
  title: string;
  description: string;
  xianyuUrl: string;
  email: string;
  status: AccountStatus;
};

const EMPTY_FORM: AccountFormState = {
  serialNumber: '',
  images: [],
  attributes: {},
  price: 0,
  costPrice: 0,
  soldPrice: 0,
  soldAt: '',
  title: '',
  description: '',
  xianyuUrl: '',
  email: '',
  status: ACCOUNT_STATUS.listed
};

const EMPTY_SELECT_VALUE = '__empty';

export function AccountDialog({
  open,
  accountId,
  mode = 'edit',
  onClose
}: {
  open: boolean;
  accountId?: number;
  mode?: 'edit' | 'view';
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const gameKey = DEFAULT_GAME_KEY;

  const [form, setForm] = useState<AccountFormState>(EMPTY_FORM);
  const [selectedShopIds, setSelectedShopIds] = useState<Record<string, boolean>>({});
  const [emailKeyword, setEmailKeyword] = useState('');
  const [emailOptions, setEmailOptions] = useState<AdminEmail[]>([]);
  const [searchingEmails, setSearchingEmails] = useState(false);
  const [imageUploading, setImageUploading] = useState(false);

  const accountQuery = useQuery({
    queryKey: ['accounts', 'detail', accountId],
    queryFn: () => fetchAccount(accountId!, gameKey),
    enabled: open && Boolean(accountId)
  });

  const definitionsQuery = useQuery({
    queryKey: ['attribute-definitions', gameKey],
    queryFn: () => fetchAttributeDefinitions(gameKey),
    enabled: open
  });

  const pubOptionsQuery = useQuery({
    queryKey: ['xianyu', 'options', accountId ?? 'new'],
    queryFn: () =>
      requestJson<Awaited<ReturnType<typeof publicationOptions>>>(
        `/api/xianyu?view=options${accountId ? `&accountId=${accountId}` : ''}`
      ),
    enabled: open
  });

  useEffect(() => {
    if (!open) return;
    setEmailKeyword('');
    setEmailOptions([]);
    if (!accountId) {
      setForm(EMPTY_FORM);
    }
  }, [open, accountId]);

  useEffect(() => {
    if (!open || !accountId || !accountQuery.data) return;
    const acc = accountQuery.data;
    setForm({
      serialNumber: acc.serialNumber,
      images: acc.images,
      attributes: acc.attributes,
      price: acc.price,
      costPrice: acc.costPrice,
      soldPrice: acc.soldPrice ?? 0,
      soldAt: acc.soldAt ?? '',
      title: acc.title,
      description: acc.description,
      xianyuUrl: acc.xianyuUrl,
      email: acc.email,
      status: acc.status
    });
  }, [open, accountId, accountQuery.data]);

  useEffect(() => {
    if (!pubOptionsQuery.data) return;
    const map: Record<string, boolean> = {};
    for (const shop of pubOptionsQuery.data.shops) {
      map[shop.id] = shop.selected && shop.valid;
    }
    setSelectedShopIds(map);
  }, [pubOptionsQuery.data]);

  const isSoldAccount = form.status === ACCOUNT_STATUS.sold;
  const isReadOnly = mode === 'view' || isSoldAccount;
  const dialogTitle = isReadOnly
    ? '查看 CODM 账号'
    : accountId
      ? '编辑 CODM 账号'
      : '新建 CODM 账号';

  const visibleAttributeDefinitions = useMemo(
    () =>
      (definitionsQuery.data ?? []).filter((definition) => {
        if (definition.enabled) return true;
        if (!accountId) return false;
        const val = form.attributes[definition.attrKey];
        return val !== undefined && val !== '';
      }),
    [accountId, definitionsQuery.data, form.attributes]
  );

  const saveMutation = useMutation({
    mutationFn: async () => {
      const writableStatus: AccountWritableStatus =
        form.status === ACCOUNT_STATUS.unlisted ? ACCOUNT_STATUS.unlisted : ACCOUNT_STATUS.listed;
      const options = pubOptionsQuery.data;
      const publishShopIds =
        options?.enabled && !options.locked
          ? options.shops
              .filter((shop) => Boolean(selectedShopIds[shop.id]) && shop.valid)
              .map((shop) => shop.id)
          : undefined;

      if (writableStatus === ACCOUNT_STATUS.listed && (!options || publishShopIds?.length === 0)) {
        throw new Error(
          pubOptionsQuery.error
            ? errorMessage(pubOptionsQuery.error, '加载店铺失败')
            : '请等待店铺加载并选择至少一家有效店铺'
        );
      }

      const payload = {
        gameKey,
        publishShopIds: publishShopIds?.length ? publishShopIds : undefined,
        serialNumber: form.serialNumber.trim() || undefined,
        images: form.images,
        attributes: form.attributes,
        price: form.price,
        costPrice: form.costPrice,
        title: form.title,
        description: form.description,
        email: form.email.trim() || undefined,
        status: writableStatus,
        xianyuUrl: form.xianyuUrl.trim() || undefined
      };

      return accountId ? updateAccount(accountId, payload) : createAccount(payload);
    },
    onSuccess: (saved) => {
      if (saved.xianyuSync && !['cancelled', 'confirmed'].includes(saved.xianyuSync)) {
        toast.warning('账号已保存，闲鱼尚未确认，请查看闲鱼管理中的发布记录');
      } else {
        toast.success(accountId ? '账号已保存' : '账号已创建');
      }
      void queryClient.invalidateQueries({ queryKey: ['accounts'] });
      void queryClient.invalidateQueries({ queryKey: ['statistics'] });
      void queryClient.invalidateQueries({ queryKey: ['emails'] });
      void queryClient.invalidateQueries({ queryKey: ['xianyu'] });
      onClose();
    },
    onError: (err) => {
      toast.error(errorMessage(err, '保存失败'));
    }
  });

  const isBusy = saveMutation.isPending || imageUploading;
  const isLoading = Boolean(accountId) && accountQuery.isLoading;
  const loadFailed = Boolean(accountId) && accountQuery.isError;

  function updateForm(patch: Partial<AccountFormState>) {
    setForm((prev) => ({ ...prev, ...patch }));
  }

  function updateAttribute(key: string, value: AccountAttributePrimitive | undefined) {
    setForm((prev) => {
      const nextAttributes = { ...prev.attributes };
      if (value === undefined || value === '') {
        delete nextAttributes[key];
      } else {
        nextAttributes[key] = value;
      }
      return { ...prev, attributes: nextAttributes };
    });
  }

  async function searchEmails() {
    if (searchingEmails) return;
    setSearchingEmails(true);
    try {
      const result = await fetchEmails({
        game_key: gameKey,
        keyword: emailKeyword,
        limit: 20,
        page: 1
      });
      setEmailOptions(result.list);
    } catch (searchError) {
      toast.error(errorMessage(searchError, '搜索失败'));
    } finally {
      setSearchingEmails(false);
    }
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isReadOnly || isBusy || loadFailed) return;
    saveMutation.mutate();
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !isBusy) {
          onClose();
        }
      }}
    >
      <DialogContent
        showCloseButton={!isBusy}
        className='flex h-[92dvh] max-h-[92dvh] w-[calc(100vw-1.5rem)] max-w-5xl flex-col gap-0 overflow-hidden p-0 sm:max-w-5xl'
      >
        <DialogHeader className='shrink-0 border-b px-6 py-4 pr-12'>
          <div className='flex items-center gap-2'>
            <DialogTitle>{dialogTitle}</DialogTitle>
            {isReadOnly ? <Badge variant='secondary'>只读</Badge> : null}
          </div>
          <DialogDescription>
            {accountId
              ? '维护账号基础信息、图片素材、属性配置、绑定邮箱与详细描述。'
              : '填写并发布新的 CODM 账号，序列号留空将自动递增生成。'}
          </DialogDescription>
        </DialogHeader>

        <form
          id='account-editor-form'
          onSubmit={handleSubmit}
          className='min-h-0 flex-1 overflow-y-auto px-6 py-5'
        >
          {isLoading ? (
            <AccountFormSkeleton />
          ) : loadFailed ? (
            <Alert variant='destructive'>
              <Icons.alertCircle className='size-4' />
              <AlertDescription>
                {errorMessage(accountQuery.error, '加载账号详情失败')}
              </AlertDescription>
            </Alert>
          ) : (
            <div className='grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]'>
              <div className='order-2 space-y-5 lg:order-1'>
                <Card className='shadow-none'>
                  <CardHeader className='border-b py-3'>
                    <CardTitle className='text-sm font-semibold'>商品图片</CardTitle>
                  </CardHeader>
                  <CardContent className='pt-4'>
                    <ImageUploader
                      disabled={isReadOnly}
                      folder={`${gameKey}-accounts/`}
                      images={form.images}
                      maxCount={10}
                      onUploadingChange={setImageUploading}
                      onChange={(images) => updateForm({ images })}
                    />
                  </CardContent>
                </Card>

                <Card className='shadow-none'>
                  <CardHeader className='border-b py-3'>
                    <CardTitle className='text-sm font-semibold'>账号描述</CardTitle>
                  </CardHeader>
                  <CardContent className='pt-4'>
                    <RichTextEditor
                      readOnly={isReadOnly}
                      value={form.description}
                      onChange={(description) => updateForm({ description })}
                    />
                  </CardContent>
                </Card>
              </div>

              <Card className='order-1 h-fit shadow-none lg:order-2'>
                <CardHeader className='border-b py-3'>
                  <CardTitle className='text-sm font-semibold'>基础信息</CardTitle>
                </CardHeader>
                <CardContent className='space-y-3.5 pt-4'>
                  <Field>
                    <FieldLabel htmlFor='acc-serial'>序列号</FieldLabel>
                    <Input
                      id='acc-serial'
                      disabled={isReadOnly}
                      placeholder='留空自动生成'
                      value={form.serialNumber}
                      onChange={(event) => updateForm({ serialNumber: event.target.value })}
                    />
                  </Field>

                  <Field>
                    <FieldLabel htmlFor='acc-title'>标题</FieldLabel>
                    <Input
                      id='acc-title'
                      disabled={isReadOnly}
                      required
                      placeholder='请输入账号标题'
                      value={form.title}
                      onChange={(event) => updateForm({ title: event.target.value })}
                    />
                  </Field>

                  <div className='grid grid-cols-2 gap-3'>
                    <Field>
                      <FieldLabel htmlFor='acc-price'>标价（元）</FieldLabel>
                      <Input
                        id='acc-price'
                        disabled={isReadOnly}
                        min={0}
                        required
                        step='0.01'
                        type='number'
                        value={form.price}
                        onChange={(event) => updateForm({ price: Number(event.target.value) })}
                      />
                    </Field>
                    <Field>
                      <FieldLabel htmlFor='acc-cost'>成本价（元）</FieldLabel>
                      <Input
                        id='acc-cost'
                        disabled={isReadOnly}
                        min={0}
                        required
                        step='0.01'
                        type='number'
                        value={form.costPrice}
                        onChange={(event) => updateForm({ costPrice: Number(event.target.value) })}
                      />
                    </Field>
                  </div>

                  <Field>
                    <FieldLabel>状态</FieldLabel>
                    <Select
                      disabled={isReadOnly}
                      items={[
                        { value: String(ACCOUNT_STATUS.listed), label: '上架' },
                        { value: String(ACCOUNT_STATUS.unlisted), label: '下架' },
                        {
                          value: String(ACCOUNT_STATUS.sold),
                          label: ACCOUNT_STATUS_LABELS[ACCOUNT_STATUS.sold]
                        }
                      ]}
                      value={String(form.status)}
                      onValueChange={(value) => {
                        if (!value) return;
                        updateForm({
                          status:
                            value === String(ACCOUNT_STATUS.unlisted)
                              ? ACCOUNT_STATUS.unlisted
                              : ACCOUNT_STATUS.listed
                        });
                      }}
                    >
                      <SelectTrigger className='w-full'>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={String(ACCOUNT_STATUS.listed)}>上架</SelectItem>
                        <SelectItem value={String(ACCOUNT_STATUS.unlisted)}>下架</SelectItem>
                        {isSoldAccount ? (
                          <SelectItem value={String(ACCOUNT_STATUS.sold)}>
                            {ACCOUNT_STATUS_LABELS[ACCOUNT_STATUS.sold]}
                          </SelectItem>
                        ) : null}
                      </SelectContent>
                    </Select>
                  </Field>

                  {pubOptionsQuery.error ? (
                    <p role='alert' className='text-destructive text-xs'>
                      {errorMessage(pubOptionsQuery.error, '加载闲鱼店铺失败')}
                    </p>
                  ) : null}

                  {pubOptionsQuery.data?.enabled ? (
                    <div className='space-y-2 rounded-lg border p-3'>
                      <div className='text-sm font-medium'>闲鱼发布店铺</div>
                      {pubOptionsQuery.data.locked ? (
                        <p className='text-muted-foreground text-xs'>已关联商品沿用原店铺</p>
                      ) : null}
                      <div className='space-y-2'>
                        {pubOptionsQuery.data.shops.map((shop) => (
                          <label
                            key={shop.id}
                            className='flex items-center gap-2 text-sm leading-none'
                          >
                            <Checkbox
                              checked={Boolean(selectedShopIds[shop.id]) && shop.valid}
                              disabled={
                                !shop.valid ||
                                isReadOnly ||
                                pubOptionsQuery.data.locked ||
                                saveMutation.isPending
                              }
                              onCheckedChange={(checked) =>
                                setSelectedShopIds((prev) => ({
                                  ...prev,
                                  [shop.id]: Boolean(checked)
                                }))
                              }
                            />
                            <span>
                              {shop.name}
                              {!shop.valid ? '（授权失效）' : ''}
                            </span>
                          </label>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  {isSoldAccount ? (
                    <div className='border-border grid grid-cols-2 gap-3 border-t pt-3'>
                      <Field>
                        <FieldLabel>成交价</FieldLabel>
                        <Input disabled value={formatPrice(form.soldPrice)} />
                      </Field>
                      <Field>
                        <FieldLabel>毛利润</FieldLabel>
                        <Input disabled value={formatPrice(form.soldPrice - form.costPrice)} />
                      </Field>
                      <Field className='col-span-2'>
                        <FieldLabel>售出时间</FieldLabel>
                        <Input disabled value={form.soldAt ? formatDate(form.soldAt) : '-'} />
                      </Field>
                    </div>
                  ) : null}

                  {definitionsQuery.isLoading ? (
                    <div className='border-border space-y-2 border-t pt-3'>
                      <Skeleton className='h-4 w-20' />
                      <Skeleton className='h-9 w-full' />
                    </div>
                  ) : visibleAttributeDefinitions.length > 0 ? (
                    <div className='border-border space-y-3 border-t pt-3'>
                      <div className='text-sm font-medium'>自定义属性</div>
                      {visibleAttributeDefinitions.map((definition) => (
                        <AttributeField
                          key={definition.attrKey}
                          definition={definition}
                          value={form.attributes[definition.attrKey]}
                          disabled={isReadOnly}
                          onChange={(value) => updateAttribute(definition.attrKey, value)}
                        />
                      ))}
                    </div>
                  ) : null}

                  <Field>
                    <FieldLabel htmlFor='acc-xianyu-url'>闲鱼链接</FieldLabel>
                    <Input
                      id='acc-xianyu-url'
                      disabled={isReadOnly}
                      placeholder='https://...'
                      value={form.xianyuUrl}
                      onChange={(event) => updateForm({ xianyuUrl: event.target.value })}
                    />
                  </Field>

                  <div className='space-y-2'>
                    <Field>
                      <FieldLabel htmlFor='acc-email'>绑定邮箱</FieldLabel>
                      <Input
                        id='acc-email'
                        disabled={isReadOnly}
                        required
                        placeholder='请输入或搜索选择邮箱'
                        value={form.email}
                        onChange={(event) => updateForm({ email: event.target.value })}
                      />
                    </Field>

                    {!isReadOnly ? (
                      <div className='flex gap-2'>
                        <Input
                          className='min-w-0'
                          placeholder='按关键字搜索邮箱...'
                          value={emailKeyword}
                          onChange={(event) => setEmailKeyword(event.target.value)}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter') {
                              event.preventDefault();
                              void searchEmails();
                            }
                          }}
                        />
                        <Button
                          disabled={searchingEmails}
                          aria-label='搜索邮箱'
                          type='button'
                          variant='secondary'
                          onClick={() => void searchEmails()}
                        >
                          {searchingEmails ? (
                            <Icons.spinner className='size-4 animate-spin' />
                          ) : (
                            <Icons.search className='size-4' />
                          )}
                        </Button>
                      </div>
                    ) : null}

                    {!isReadOnly && emailOptions.length > 0 ? (
                      <div className='border-border max-h-48 overflow-y-auto rounded-lg border'>
                        {emailOptions.map((item) => (
                          <button
                            key={item.id}
                            className='border-border hover:bg-accent flex w-full items-center justify-between gap-2 border-b px-3 py-2 text-left text-sm last:border-b-0 disabled:cursor-not-allowed disabled:opacity-50'
                            disabled={item.bindStatus === EMAIL_BIND_STATUS.bound}
                            type='button'
                            onClick={() => updateForm({ email: item.email })}
                          >
                            <span className='min-w-0 truncate'>{item.email}</span>
                            <EmailStatusBadge status={item.bindStatus} />
                          </button>
                        ))}
                      </div>
                    ) : !isReadOnly ? (
                      <p className='text-muted-foreground text-xs'>
                        可直接输入邮箱，也可搜索后点选未绑定邮箱。
                      </p>
                    ) : null}
                  </div>
                </CardContent>
              </Card>
            </div>
          )}
        </form>

        <DialogFooter className='mx-0 mb-0 shrink-0 border-t px-6 py-4'>
          <Button variant='outline' type='button' disabled={isBusy} onClick={onClose}>
            {isReadOnly ? '关闭' : '取消'}
          </Button>
          {!isReadOnly ? (
            <LoadingButton
              form='account-editor-form'
              loading={saveMutation.isPending}
              disabled={isBusy || loadFailed || isLoading}
              type='submit'
            >
              {saveMutation.isPending ? '保存中...' : '保存账号'}
            </LoadingButton>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function AttributeField({
  disabled = false,
  definition,
  onChange,
  value
}: {
  disabled?: boolean;
  definition: GameAttributeDefinition;
  onChange: (value: AccountAttributePrimitive | undefined) => void;
  value: AccountAttributePrimitive | undefined;
}) {
  if (definition.type === 'select') {
    const selectValue = typeof value === 'string' ? value : EMPTY_SELECT_VALUE;
    const currentValueOption =
      typeof value === 'string' &&
      value &&
      !definition.options.some((option) => option.value === value)
        ? { label: `当前值：${value}`, value }
        : null;

    const items = [
      { value: EMPTY_SELECT_VALUE, label: '未选择' },
      ...(currentValueOption ? [currentValueOption] : []),
      ...definition.options
    ];

    return (
      <Field>
        <FieldLabel className='flex items-center gap-2'>
          <span>{definition.label}</span>
          {!definition.enabled ? <Badge variant='secondary'>已停用</Badge> : null}
        </FieldLabel>
        <Select
          disabled={disabled}
          items={items}
          value={selectValue}
          onValueChange={(nextValue) =>
            onChange(!nextValue || nextValue === EMPTY_SELECT_VALUE ? undefined : nextValue)
          }
        >
          <SelectTrigger className='w-full'>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {items.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
    );
  }

  return (
    <Field>
      <FieldLabel className='flex items-center gap-2'>
        <span>
          {definition.label}
          {definition.unit ? `（${definition.unit}）` : ''}
        </span>
        {!definition.enabled ? <Badge variant='secondary'>已停用</Badge> : null}
      </FieldLabel>
      <Input
        disabled={disabled}
        min={0}
        step={1}
        type='number'
        value={typeof value === 'number' ? value : ''}
        onChange={(event) => {
          const nextValue = event.target.value;
          onChange(nextValue ? Number(nextValue) : undefined);
        }}
      />
    </Field>
  );
}

function AccountFormSkeleton() {
  return (
    <div className='grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]'>
      <div className='space-y-4'>
        <Skeleton className='h-48 w-full rounded-xl' />
        <Skeleton className='h-52 w-full rounded-xl' />
      </div>
      <Skeleton className='h-[460px] w-full rounded-xl' />
    </div>
  );
}
