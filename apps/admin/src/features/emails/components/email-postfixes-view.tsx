'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { AdminEmailPostfix } from '@wuliuqi/types';
import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';
import { Icons } from '@/components/icons';
import PageContainer from '@/components/layout/page-container';
import { AlertModal } from '@/components/modal/alert-modal';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { LoadingButton } from '@/components/ui/loading-button';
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
  createEmailPostfix,
  deleteEmailPostfix,
  fetchEmailPostfixes,
  updateEmailPostfix
} from '@/lib/client-api';
import { errorMessage } from '@/lib/feedback';
import { cn } from '@/lib/utils';

export function EmailPostfixesView() {
  const queryClient = useQueryClient();
  const [postfixValue, setPostfixValue] = useState('');
  const [sortOrder, setSortOrder] = useState(0);
  const [deleteTarget, setDeleteTarget] = useState<AdminEmailPostfix | null>(null);

  const postfixesQuery = useQuery({
    queryKey: ['email-postfixes'],
    queryFn: fetchEmailPostfixes
  });

  const invalidate = () => void queryClient.invalidateQueries({ queryKey: ['email-postfixes'] });

  const createMutation = useMutation({
    mutationFn: () =>
      createEmailPostfix({ enabled: true, postfix: postfixValue.trim(), sortOrder }),
    onSuccess: () => {
      setPostfixValue('');
      setSortOrder(0);
      toast.success('邮箱后缀已创建');
      invalidate();
    },
    onError: (err) => toast.error(errorMessage(err, '创建邮箱后缀失败'))
  });

  const toggleMutation = useMutation({
    mutationFn: (item: AdminEmailPostfix) =>
      updateEmailPostfix(item.id, { enabled: !item.enabled }),
    onSuccess: (_, item) => {
      toast.success(item.enabled ? '邮箱后缀已停用' : '邮箱后缀已启用');
      invalidate();
    },
    onError: (err) => toast.error(errorMessage(err, '更新邮箱后缀失败'))
  });

  const deleteMutation = useMutation({
    mutationFn: (item: AdminEmailPostfix) => deleteEmailPostfix(item.id),
    onSuccess: () => {
      setDeleteTarget(null);
      toast.success('邮箱后缀已删除');
      invalidate();
    },
    onError: (err) => toast.error(errorMessage(err, '删除邮箱后缀失败'))
  });

  const postfixes = postfixesQuery.data ?? [];
  const busy = createMutation.isPending || toggleMutation.isPending || deleteMutation.isPending;

  return (
    <PageContainer
      pageTitle='邮箱后缀管理'
      pageDescription={`全局共用 ${postfixes.length} 个邮箱后缀，停用后不会影响已有邮箱。`}
      pageHeaderAction={
        <Link href='/dashboard/emails' className={cn(buttonVariants({ variant: 'outline' }))}>
          <Icons.chevronLeft className='size-4' />
          返回邮箱列表
        </Link>
      }
    >
      <div className='space-y-6'>
        <Card className='shadow-none'>
          <CardHeader>
            <CardTitle className='text-base'>新增后缀</CardTitle>
            <CardDescription>输入以 @ 开头的域名后缀及展示排序值。</CardDescription>
          </CardHeader>
          <CardContent>
            <form
              className='grid gap-3 sm:grid-cols-[minmax(180px,1fr)_140px_auto]'
              onSubmit={(event) => {
                event.preventDefault();
                if (!postfixValue.trim() || busy) return;
                createMutation.mutate();
              }}
            >
              <Input
                required
                placeholder='例如 @163.com'
                value={postfixValue}
                onChange={(event) => setPostfixValue(event.target.value)}
              />
              <Input
                min={0}
                type='number'
                placeholder='排序'
                value={sortOrder}
                onChange={(event) => setSortOrder(Number(event.target.value))}
              />
              <LoadingButton loading={createMutation.isPending} disabled={busy} type='submit'>
                <Icons.add className='size-4' />
                新增
              </LoadingButton>
            </form>
          </CardContent>
        </Card>

        <Card className='overflow-hidden py-0 shadow-none'>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>后缀</TableHead>
                <TableHead>状态</TableHead>
                <TableHead>使用中邮箱</TableHead>
                <TableHead>排序</TableHead>
                <TableHead className='text-right'>操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {postfixesQuery.isLoading ? (
                Array.from({ length: 4 }).map((_, index) => (
                  <TableRow key={index}>
                    <TableCell>
                      <Skeleton className='h-4 w-28' />
                    </TableCell>
                    <TableCell>
                      <Skeleton className='h-5 w-14' />
                    </TableCell>
                    <TableCell>
                      <Skeleton className='h-4 w-10' />
                    </TableCell>
                    <TableCell>
                      <Skeleton className='h-4 w-10' />
                    </TableCell>
                    <TableCell className='text-right'>
                      <Skeleton className='ml-auto h-8 w-24' />
                    </TableCell>
                  </TableRow>
                ))
              ) : postfixes.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className='text-muted-foreground py-10 text-center'>
                    暂无邮箱后缀
                  </TableCell>
                </TableRow>
              ) : (
                postfixes.map((postfix) => (
                  <TableRow key={postfix.id}>
                    <TableCell className='font-mono font-medium'>{postfix.postfix}</TableCell>
                    <TableCell>
                      <Badge variant={postfix.enabled ? 'default' : 'secondary'}>
                        {postfix.enabled ? '启用' : '停用'}
                      </Badge>
                    </TableCell>
                    <TableCell className='tabular-nums'>{postfix.usageCount}</TableCell>
                    <TableCell className='tabular-nums'>{postfix.sortOrder}</TableCell>
                    <TableCell className='text-right'>
                      <div className='flex justify-end gap-1.5'>
                        <Button
                          size='sm'
                          variant='outline'
                          disabled={busy}
                          onClick={() => toggleMutation.mutate(postfix)}
                        >
                          {postfix.enabled ? '停用' : '启用'}
                        </Button>
                        <Button
                          size='icon-sm'
                          variant='ghost'
                          aria-label={`删除邮箱后缀 ${postfix.postfix}`}
                          title={
                            postfix.usageCount > 0
                              ? '已被邮箱使用，只能停用'
                              : `删除邮箱后缀 ${postfix.postfix}`
                          }
                          disabled={busy || postfix.usageCount > 0}
                          onClick={() => setDeleteTarget(postfix)}
                        >
                          <Icons.trash className='text-destructive size-4' />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </Card>
      </div>

      <AlertModal
        isOpen={Boolean(deleteTarget)}
        loading={deleteMutation.isPending}
        title='删除邮箱后缀'
        description={`确认删除 ${deleteTarget?.postfix ?? ''}？删除后不会再作为邮箱候选后缀。`}
        confirmLabel='删除后缀'
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget);
        }}
      />
    </PageContainer>
  );
}
