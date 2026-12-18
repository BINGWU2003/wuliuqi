'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { Icons } from '@/components/icons';
import PageContainer from '@/components/layout/page-container';
import { AlertModal } from '@/components/modal/alert-modal';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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
  createSequenceCounter,
  fetchSequenceCounters,
  nextSequenceCounterValue,
  resetSequenceCounterValue
} from '@/lib/client-api';
import { errorMessage } from '@/lib/feedback';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';

type CounterConfirmTarget =
  | { type: 'next'; counterName: string }
  | { type: 'reset'; counterName: string; value: number };

export function SequenceCountersView() {
  const queryClient = useQueryClient();
  const [counterName, setCounterName] = useState('CODM_ACCOUNT');
  const [currentValue, setCurrentValue] = useState(0);
  const [resetValues, setResetValues] = useState<Record<string, number>>({});
  const [confirmTarget, setConfirmTarget] = useState<CounterConfirmTarget | null>(null);

  const countersQuery = useQuery({
    queryKey: ['sequence-counters'],
    queryFn: fetchSequenceCounters
  });

  const invalidate = () => void queryClient.invalidateQueries({ queryKey: ['sequence-counters'] });

  const createMutation = useMutation({
    mutationFn: () => createSequenceCounter(counterName.trim(), currentValue),
    onSuccess: () => {
      setCounterName('');
      setCurrentValue(0);
      toast.success('计数器已创建');
      invalidate();
    },
    onError: (err) => toast.error(errorMessage(err, '创建失败'))
  });

  const confirmMutation = useMutation({
    mutationFn: async (target: CounterConfirmTarget) => {
      if (target.type === 'next') {
        const res = await nextSequenceCounterValue(target.counterName);
        return `${res.counterName} 下一个值：${res.nextValue}`;
      }
      await resetSequenceCounterValue(target.counterName, target.value);
      return '计数器已重置';
    },
    onSuccess: (msg) => {
      setConfirmTarget(null);
      toast.success(msg);
      invalidate();
    },
    onError: (err) =>
      toast.error(errorMessage(err, confirmTarget?.type === 'reset' ? '重置失败' : '操作失败'))
  });

  const counters = countersQuery.data ?? [];
  const busy = createMutation.isPending || confirmMutation.isPending;

  return (
    <PageContainer
      pageTitle='序号计数器'
      pageDescription='管理用于账号序列号等自增业务编号的全局计数器。'
      pageHeaderAction={
        <Button
          variant='outline'
          disabled={countersQuery.isFetching}
          onClick={() => void countersQuery.refetch()}
        >
          <Icons.refresh className={cn('size-4', countersQuery.isFetching && 'animate-spin')} />
          刷新
        </Button>
      }
    >
      <div className='space-y-6'>
        <Card className='shadow-none'>
          <CardHeader>
            <CardTitle className='text-base'>新建计数器</CardTitle>
            <CardDescription>输入唯一的计数器名称及起始值。</CardDescription>
          </CardHeader>
          <CardContent>
            <form
              className='grid gap-3 sm:grid-cols-[1fr_180px_auto]'
              onSubmit={(event) => {
                event.preventDefault();
                if (!counterName.trim() || busy) return;
                createMutation.mutate();
              }}
            >
              <Input
                disabled={busy}
                required
                placeholder='计数器名称'
                value={counterName}
                onChange={(event) => setCounterName(event.target.value)}
              />
              <Input
                disabled={busy}
                min={0}
                type='number'
                value={currentValue}
                onChange={(event) => setCurrentValue(Number(event.target.value))}
              />
              <LoadingButton loading={createMutation.isPending} disabled={busy} type='submit'>
                <Icons.add className='size-4' />
                创建
              </LoadingButton>
            </form>
          </CardContent>
        </Card>

        <Card className='overflow-hidden py-0 shadow-none'>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>名称</TableHead>
                <TableHead>游戏</TableHead>
                <TableHead>用途</TableHead>
                <TableHead>当前值</TableHead>
                <TableHead>更新时间</TableHead>
                <TableHead className='text-right'>操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {countersQuery.isLoading ? (
                Array.from({ length: 4 }).map((_, i) => (
                  <TableRow key={i}>
                    {Array.from({ length: 6 }).map((__, j) => (
                      <TableCell key={j}>
                        <Skeleton className='h-4 w-20' />
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              ) : counters.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className='text-muted-foreground py-10 text-center'>
                    暂无计数器
                  </TableCell>
                </TableRow>
              ) : (
                counters.map((counter) => (
                  <TableRow key={counter.id}>
                    <TableCell>
                      <div className='font-medium'>
                        {counter.displayName ?? counter.counterName}
                      </div>
                      <div className='text-muted-foreground font-mono text-xs'>
                        {counter.counterName}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant='secondary'>{counter.gameLabel ?? '自定义'}</Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant='outline'>{counter.purpose ?? '自定义'}</Badge>
                    </TableCell>
                    <TableCell className='font-mono font-semibold tabular-nums'>
                      {counter.currentValue}
                    </TableCell>
                    <TableCell className='text-muted-foreground text-xs'>
                      {formatDate(counter.updatedAt)}
                    </TableCell>
                    <TableCell className='text-right'>
                      <div className='flex items-center justify-end gap-2'>
                        <Input
                          className='h-8 w-24'
                          disabled={busy}
                          min={0}
                          type='number'
                          value={resetValues[counter.counterName] ?? 0}
                          onChange={(event) =>
                            setResetValues((prev) => ({
                              ...prev,
                              [counter.counterName]: Number(event.target.value)
                            }))
                          }
                        />
                        <Button
                          size='sm'
                          variant='outline'
                          disabled={busy}
                          onClick={() =>
                            setConfirmTarget({
                              counterName: counter.counterName,
                              type: 'reset',
                              value: resetValues[counter.counterName] ?? 0
                            })
                          }
                        >
                          <Icons.restore className='size-3.5' />
                          重置
                        </Button>
                        <Button
                          size='sm'
                          disabled={busy}
                          onClick={() =>
                            setConfirmTarget({
                              counterName: counter.counterName,
                              type: 'next'
                            })
                          }
                        >
                          下一个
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
        isOpen={Boolean(confirmTarget)}
        loading={confirmMutation.isPending}
        title={confirmTarget?.type === 'reset' ? '重置计数器' : '推进计数器'}
        description={
          confirmTarget?.type === 'reset'
            ? `确认将 ${confirmTarget.counterName} 重置为 ${confirmTarget.value}？此操作会立即写入服务端。`
            : `确认获取 ${confirmTarget?.counterName ?? ''} 的下一个值？此操作会立即推进当前计数。`
        }
        confirmLabel='确认'
        variant={confirmTarget?.type === 'reset' ? 'destructive' : 'default'}
        onClose={() => setConfirmTarget(null)}
        onConfirm={() => {
          if (confirmTarget) confirmMutation.mutate(confirmTarget);
        }}
      />
    </PageContainer>
  );
}
