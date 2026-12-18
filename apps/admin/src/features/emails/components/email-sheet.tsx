'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  DEFAULT_GAME_KEY,
  EMAIL_BIND_STATUS,
  EMAIL_BIND_STATUS_LABELS,
  type EmailBindStatus
} from '@wuliuqi/types';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Icons } from '@/components/icons';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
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
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle
} from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { createEmail, fetchEmail, fetchEmailPostfixes, updateEmail } from '@/lib/client-api';
import { errorMessage } from '@/lib/feedback';

export function EmailSheet({
  open,
  emailId,
  onClose
}: {
  open: boolean;
  emailId?: number;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const gameKey = DEFAULT_GAME_KEY;

  const [prefix, setPrefix] = useState('');
  const [postfix, setPostfix] = useState('@163.com');
  const [bindStatus, setBindStatus] = useState<EmailBindStatus>(EMAIL_BIND_STATUS.unbound);

  const postfixesQuery = useQuery({
    queryKey: ['email-postfixes'],
    queryFn: fetchEmailPostfixes,
    enabled: open
  });

  const emailQuery = useQuery({
    queryKey: ['emails', 'detail', emailId],
    queryFn: () => fetchEmail(emailId!, gameKey),
    enabled: open && Boolean(emailId)
  });

  const postfixOptions = useMemo(() => postfixesQuery.data ?? [], [postfixesQuery.data]);
  const boundAccountId = emailId ? (emailQuery.data?.boundAccountId ?? null) : null;
  const isLinkedToAccount = Boolean(emailId && boundAccountId);
  const hasEnabledPostfix = postfixOptions.some((option) => option.enabled);

  const selectablePostfixes = useMemo(
    () => postfixOptions.filter((option) => option.enabled || option.postfix === postfix),
    [postfix, postfixOptions]
  );

  useEffect(() => {
    if (!open) return;
    if (!emailId) {
      setPrefix('');
      setBindStatus(EMAIL_BIND_STATUS.unbound);
      const firstEnabled = postfixOptions.find((option) => option.enabled);
      if (firstEnabled) setPostfix(firstEnabled.postfix);
    }
  }, [open, emailId, postfixOptions]);

  useEffect(() => {
    if (!open || !emailId || !emailQuery.data) return;
    setPrefix(emailQuery.data.prefix);
    setPostfix(emailQuery.data.postfix);
    setBindStatus(emailQuery.data.bindStatus);
  }, [open, emailId, emailQuery.data]);

  const saveMutation = useMutation({
    mutationFn: () =>
      emailId
        ? updateEmail(emailId, { bindStatus, gameKey, postfix, prefix })
        : createEmail({ bindStatus, gameKey, postfix, prefix }),
    onSuccess: () => {
      toast.success(emailId ? '邮箱已保存' : '邮箱已创建');
      void queryClient.invalidateQueries({ queryKey: ['emails'] });
      void queryClient.invalidateQueries({ queryKey: ['email-postfixes'] });
      onClose();
    },
    onError: (err) => toast.error(errorMessage(err, '保存失败'))
  });

  const loading = postfixesQuery.isLoading || (Boolean(emailId) && emailQuery.isLoading);
  const loadFailed = postfixesQuery.isError || (Boolean(emailId) && emailQuery.isError);

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      saveMutation.isPending ||
      loading ||
      isLinkedToAccount ||
      loadFailed ||
      (!emailId && !hasEnabledPostfix)
    ) {
      return;
    }
    saveMutation.mutate();
  }

  return (
    <Sheet
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !saveMutation.isPending) {
          onClose();
        }
      }}
    >
      <SheetContent className='flex w-full flex-col gap-0 p-0 sm:max-w-lg'>
        <SheetHeader className='border-b px-6 py-4'>
          <SheetTitle>{emailId ? '编辑邮箱' : '新建邮箱'}</SheetTitle>
          <SheetDescription>维护邮箱前缀、后缀域名及当前绑定状态。</SheetDescription>
        </SheetHeader>

        <form
          id='email-sheet-form'
          onSubmit={handleSubmit}
          className='flex-1 space-y-4 overflow-y-auto px-6 py-5'
        >
          {loading ? (
            <div className='space-y-4'>
              <Skeleton className='h-10 w-full' />
              <Skeleton className='h-10 w-full' />
              <Skeleton className='h-10 w-full' />
              <Skeleton className='h-20 w-full' />
            </div>
          ) : loadFailed ? (
            <Alert variant='destructive'>
              <Icons.alertCircle className='size-4' />
              <AlertDescription>
                {errorMessage(emailQuery.error ?? postfixesQuery.error, '加载邮箱数据失败')}
              </AlertDescription>
            </Alert>
          ) : (
            <>
              {isLinkedToAccount ? (
                <Alert>
                  <Icons.info className='size-4' />
                  <AlertDescription>
                    已关联账号{' '}
                    <Link
                      className='text-primary font-medium underline underline-offset-4'
                      href={`/dashboard/accounts?edit=${boundAccountId}`}
                      onClick={onClose}
                    >
                      #{boundAccountId}
                    </Link>
                    ，邮箱信息不可修改。
                  </AlertDescription>
                </Alert>
              ) : null}

              <Field>
                <FieldLabel htmlFor='email-prefix'>邮箱前缀</FieldLabel>
                <Input
                  id='email-prefix'
                  disabled={isLinkedToAccount}
                  required
                  placeholder='例如 codm_001'
                  value={prefix}
                  onChange={(event) => setPrefix(event.target.value)}
                />
              </Field>

              <Field>
                <FieldLabel>邮箱后缀</FieldLabel>
                <Select
                  disabled={isLinkedToAccount}
                  items={selectablePostfixes.map((opt) => ({
                    value: opt.postfix,
                    label: `${opt.postfix}${opt.enabled ? '' : '（已停用）'}`
                  }))}
                  value={postfix}
                  onValueChange={(value) => {
                    if (value) setPostfix(value);
                  }}
                >
                  <SelectTrigger className='w-full'>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {selectablePostfixes.map((option) => (
                      <SelectItem key={option.id} value={option.postfix}>
                        {option.postfix}
                        {option.enabled ? '' : '（已停用）'}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>

              <Field>
                <FieldLabel>绑定状态</FieldLabel>
                <Select
                  disabled={isLinkedToAccount}
                  items={[
                    {
                      value: String(EMAIL_BIND_STATUS.unbound),
                      label: EMAIL_BIND_STATUS_LABELS[EMAIL_BIND_STATUS.unbound]
                    },
                    {
                      value: String(EMAIL_BIND_STATUS.bound),
                      label: EMAIL_BIND_STATUS_LABELS[EMAIL_BIND_STATUS.bound]
                    }
                  ]}
                  value={String(bindStatus)}
                  onValueChange={(value) => {
                    if (!value) return;
                    setBindStatus(
                      value === String(EMAIL_BIND_STATUS.bound)
                        ? EMAIL_BIND_STATUS.bound
                        : EMAIL_BIND_STATUS.unbound
                    );
                  }}
                >
                  <SelectTrigger className='w-full'>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={String(EMAIL_BIND_STATUS.unbound)}>
                      {EMAIL_BIND_STATUS_LABELS[EMAIL_BIND_STATUS.unbound]}
                    </SelectItem>
                    <SelectItem value={String(EMAIL_BIND_STATUS.bound)}>
                      {EMAIL_BIND_STATUS_LABELS[EMAIL_BIND_STATUS.bound]}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </Field>

              <div className='bg-muted/60 rounded-lg border p-3.5 text-sm'>
                <div className='text-muted-foreground text-xs'>完整邮箱预览</div>
                <div className='mt-1 font-mono font-medium break-all'>
                  {prefix || 'prefix'}
                  {postfix}
                </div>
                {!hasEnabledPostfix ? (
                  <p className='text-destructive mt-2 text-xs'>
                    当前没有启用的邮箱后缀，请先前往「邮箱后缀」页面新增并启用。
                  </p>
                ) : null}
              </div>
            </>
          )}
        </form>

        <SheetFooter className='shrink-0 flex-col-reverse border-t bg-muted/50 px-6 py-4 sm:flex-row sm:justify-end'>
          <Button
            variant='outline'
            type='button'
            disabled={saveMutation.isPending}
            onClick={onClose}
          >
            取消
          </Button>
          <LoadingButton
            form='email-sheet-form'
            loading={saveMutation.isPending}
            disabled={
              saveMutation.isPending ||
              loading ||
              isLinkedToAccount ||
              loadFailed ||
              (!emailId && !hasEnabledPostfix)
            }
            type='submit'
          >
            {saveMutation.isPending ? '保存中...' : '保存邮箱'}
          </LoadingButton>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
