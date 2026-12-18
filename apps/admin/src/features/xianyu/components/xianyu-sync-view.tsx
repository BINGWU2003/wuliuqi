'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { syncDashboard } from '@wuliuqi/domain';
import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';
import { Icons } from '@/components/icons';
import PageContainer from '@/components/layout/page-container';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { requestJson } from '@/lib/client-api';
import { errorMessage } from '@/lib/feedback';
import { cn } from '@/lib/utils';

type Data = Awaited<ReturnType<typeof syncDashboard>>;
const endpoint = '/api/xianyu/sync';

const labels: Record<string, string> = {
  mapping: '关联复核',
  title: '标题',
  description: '描述',
  images: '图片',
  priceCents: '售价（分）',
  status: '状态',
  push: '消息推送',
  incremental: '增量扫描',
  full: '全量核对',
  publication: '后台发布',
  resolve: '人工裁决',
  done: '完成',
  failed: '失败',
  queued: '排队中'
};

function formatFieldValue(row: unknown, key: string) {
  const v = (row as Record<string, unknown>)[key];
  if (key === 'status') return v === 22 ? '在售' : '下架';
  if (Array.isArray(v)) return v.join('\n');
  return String(v ?? '—');
}

export function XianyuSyncView() {
  const queryClient = useQueryClient();
  const [choices, setChoices] = useState<Record<string, Record<string, string>>>({});

  const syncQuery = useQuery({
    queryKey: ['xianyu', 'sync'],
    queryFn: () => requestJson<Data>(endpoint)
  });

  const actionMutation = useMutation({
    mutationFn: (body: object) =>
      requestJson<Data>(endpoint, { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: (nextData) => {
      queryClient.setQueryData(['xianyu', 'sync'], nextData);
      void queryClient.invalidateQueries({ queryKey: ['xianyu', 'alerts'] });
      toast.success('已处理，请核对同步记录');
    },
    onError: (err) => toast.error(errorMessage(err, '同步操作失败'))
  });

  const data = syncQuery.data;
  const busy = actionMutation.isPending || syncQuery.isFetching;

  return (
    <PageContainer
      pageTitle='闲鱼同步中心'
      pageDescription='管理同步告警、增量/全量扫描策略、冲突裁决与重试队列。'
      pageHeaderAction={
        <>
          <Link href='/dashboard/xianyu' className={cn(buttonVariants({ variant: 'outline' }))}>
            <Icons.chevronLeft className='size-4' />
            返回商品管理
          </Link>
          <Button
            variant='outline'
            disabled={busy}
            onClick={() => void syncQuery.refetch()}
          >
            <Icons.refresh className={cn('size-4', syncQuery.isFetching && 'animate-spin')} />
            刷新
          </Button>
        </>
      }
    >
      <div className='space-y-5 text-sm'>
        {syncQuery.isError ? (
          <Alert variant='destructive'>
            <Icons.alertCircle className='size-4' />
            <AlertDescription>{errorMessage(syncQuery.error, '加载同步中心失败')}</AlertDescription>
          </Alert>
        ) : null}

        {syncQuery.isLoading && !data ? (
          <div className='space-y-4'>
            <Skeleton className='h-36 w-full rounded-xl' />
            <Skeleton className='h-44 w-full rounded-xl' />
            <Skeleton className='h-44 w-full rounded-xl' />
          </div>
        ) : data ? (
          <>
            <Card id='alerts' className='shadow-none'>
              <CardHeader>
                <div className='flex items-center justify-between'>
                  <CardTitle className='text-base'>站内告警</CardTitle>
                  <Badge variant={data.alerts.count > 0 ? 'destructive' : 'secondary'}>
                    {data.alerts.count} 条待确认
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className='space-y-3'>
                {data.alerts.list.length === 0 ? (
                  <p className='text-muted-foreground'>当前没有未解决的告警</p>
                ) : (
                  data.alerts.list.map((a) => (
                    <div
                      className='border-border flex flex-wrap items-center gap-3 border-t pt-3 first:border-t-0 first:pt-0'
                      key={a.key}
                    >
                      <span
                        className={cn(
                          'flex-1',
                          a.acknowledgedBy ? 'text-muted-foreground' : 'text-destructive font-medium'
                        )}
                      >
                        {a.message}
                      </span>
                      <time className='text-muted-foreground text-xs'>
                        {new Date(a.updatedAt).toLocaleString()}
                      </time>
                      {a.accountId ? (
                        <Link
                          className='text-primary text-xs underline underline-offset-2'
                          href={`/dashboard/xianyu/operations?accountId=${a.accountId}`}
                        >
                          商品历史
                        </Link>
                      ) : null}
                      {a.productId ? (
                        <Link
                          className='text-primary text-xs underline underline-offset-2'
                          href={`/dashboard/xianyu/operations?productId=${a.productId}`}
                        >
                          管家 {a.productId} · 核对关联
                        </Link>
                      ) : null}
                      {a.key.startsWith('publication/') ? (
                        <Link
                          className='text-primary text-xs underline underline-offset-2'
                          href='/dashboard/xianyu?view=publications'
                        >
                          发布记录
                        </Link>
                      ) : null}
                      {a.acknowledgedBy ? (
                        <Badge variant='outline'>成员 #{a.acknowledgedBy} 已知悉</Badge>
                      ) : (
                        <Button
                          variant='outline'
                          size='sm'
                          disabled={busy}
                          onClick={() =>
                            actionMutation.mutate({
                              action: 'ack',
                              key: a.key,
                              version: a.updatedAt
                            })
                          }
                        >
                          标为已知悉
                        </Button>
                      )}
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            {data.mock ? (
              <Card className='shadow-none'>
                <CardContent className='pt-5'>
                  <details>
                    <summary className='cursor-pointer font-semibold'>
                      本地模拟 · 在闲鱼 App 修改商品
                    </summary>
                    <form
                      className='mt-4 flex flex-wrap items-center gap-3'
                      onSubmit={(e) => {
                        e.preventDefault();
                        const f = new FormData(e.currentTarget);
                        actionMutation.mutate({
                          action: 'mock',
                          productId: f.get('id'),
                          title: f.get('title') || undefined,
                          price: f.get('price')
                            ? Math.round(Number(f.get('price')) * 100)
                            : undefined,
                          status: Number(f.get('status')) || undefined,
                          notify: f.has('notify')
                        });
                      }}
                    >
                      <Input
                        className='w-36'
                        name='id'
                        defaultValue='10001'
                        placeholder='管家商品 ID'
                        required
                      />
                      <Input className='w-48' name='title' placeholder='新标题（选填）' />
                      <Input
                        className='w-36'
                        name='price'
                        type='number'
                        min='0.01'
                        step='0.01'
                        placeholder='售价（元）'
                      />
                      <select
                        aria-label='模拟状态'
                        name='status'
                        className='border-input bg-background h-9 rounded-md border px-3 text-sm'
                      >
                        <option value=''>状态不变</option>
                        <option value='22'>上架</option>
                        <option value='31'>下架</option>
                        <option value='33'>售出</option>
                      </select>
                      <label className='flex items-center gap-1.5 text-sm'>
                        <input name='notify' type='checkbox' defaultChecked />
                        模拟推送
                      </label>
                      <Button size='sm' disabled={busy}>
                        修改模拟商品
                      </Button>
                    </form>
                  </details>
                </CardContent>
              </Card>
            ) : null}

            <Card className='shadow-none'>
              <CardHeader>
                <div className='flex flex-wrap items-center justify-between gap-2'>
                  <div>
                    <CardTitle className='text-base'>同步策略与调度</CardTitle>
                    <CardDescription className='mt-1'>
                      {data.options.enabled ? '同步已开启' : '同步已暂停'} · 待处理 {data.queued}{' '}
                      · 最近增量扫描{' '}
                      {data.cursor ? new Date(data.cursor * 1000).toLocaleString() : '暂无'} ·
                      全量扫描 {data.fullDay || '暂无'}
                    </CardDescription>
                  </div>
                  <div className='flex gap-2'>
                    {(['incremental', 'full'] as const).map((manual) => (
                      <Button
                        size='sm'
                        variant='outline'
                        key={manual}
                        disabled={busy || !data.options.enabled}
                        onClick={() => actionMutation.mutate({ action: 'scan', manual })}
                      >
                        立即{labels[manual]}
                      </Button>
                    ))}
                  </div>
                </div>
              </CardHeader>
              <CardContent className='space-y-4'>
                <form
                  key={JSON.stringify(data.options)}
                  className='flex flex-wrap items-center gap-4'
                  onSubmit={(e) => {
                    e.preventDefault();
                    const f = new FormData(e.currentTarget);
                    actionMutation.mutate({
                      action: 'settings',
                      options: {
                        enabled: f.has('enabled'),
                        push: f.has('push'),
                        incremental: f.has('incremental'),
                        full: f.has('full'),
                        ai: f.has('ai'),
                        minutes: Number(f.get('minutes')),
                        retries: Number(f.get('retries'))
                      }
                    });
                  }}
                >
                  {(['enabled', 'push', 'incremental', 'full', 'ai'] as const).map((k) => (
                    <label key={k} className='flex items-center gap-1.5 text-sm'>
                      <input type='checkbox' name={k} defaultChecked={data.options[k]} />
                      {k === 'enabled' ? '同步总开关' : k === 'ai' ? 'AI 属性建议' : labels[k]}
                    </label>
                  ))}
                  <label className='flex items-center gap-2 text-sm'>
                    <span>增量间隔（分钟）</span>
                    <Input
                      className='h-8 w-20'
                      name='minutes'
                      type='number'
                      required
                      min={1}
                      max={1440}
                      defaultValue={data.options.minutes}
                    />
                  </label>
                  <label className='flex items-center gap-2 text-sm'>
                    <span>最多重试</span>
                    <Input
                      className='h-8 w-16'
                      name='retries'
                      type='number'
                      required
                      min={0}
                      max={5}
                      defaultValue={data.options.retries}
                    />
                  </label>
                  <Button size='sm' disabled={busy}>
                    保存设置
                  </Button>
                </form>
                <p className='text-muted-foreground text-xs'>
                  暂停后推送仍会入库。扫描按批执行，剩余任务由定时调度继续处理。失败的扫描需先重试。
                </p>
              </CardContent>
            </Card>

            {data.conflicts.length > 0 ? (
              <div className='space-y-3'>
                <h2 className='text-base font-semibold'>
                  待裁决冲突 · {data.conflicts.length}
                </h2>
                {data.conflicts.map((c) => (
                  <Card key={c.version} className='shadow-none'>
                    <CardHeader>
                      <CardTitle className='text-base'>管家商品 {c.productId}</CardTitle>
                    </CardHeader>
                    <CardContent className='space-y-4'>
                      {c.fields.map((k) => (
                        <fieldset key={k} className='space-y-2'>
                          <legend className='font-medium'>{labels[k]}</legend>
                          <p className='text-muted-foreground text-xs break-all'>
                            上次同步：{formatFieldValue(c.baseline, k)}
                          </p>
                          <div className='grid gap-2 md:grid-cols-2'>
                            {(['local', 'remote'] as const).map((side) => (
                              <label
                                key={side}
                                className='has-checked:border-primary has-checked:bg-accent/40 cursor-pointer rounded-lg border p-3 text-xs break-all whitespace-pre-wrap transition-colors'
                              >
                                <input
                                  type='radio'
                                  className='mr-2'
                                  name={c.version + k}
                                  onChange={() =>
                                    setChoices((v) => ({
                                      ...v,
                                      [c.version]: { ...v[c.version], [k]: side }
                                    }))
                                  }
                                />
                                <strong>{side === 'local' ? '后台' : '闲鱼'}</strong> ·{' '}
                                {formatFieldValue(c[side], k)}
                              </label>
                            ))}
                          </div>
                        </fieldset>
                      ))}
                      <Button
                        size='sm'
                        disabled={
                          busy ||
                          !data.options.enabled ||
                          c.fields.some((k) => !choices[c.version]?.[k])
                        }
                        onClick={() =>
                          actionMutation.mutate({
                            action: 'resolve',
                            resolution: {
                              productId: c.productId,
                              version: c.version,
                              choices: choices[c.version]
                            }
                          })
                        }
                      >
                        按所选值同步
                      </Button>
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : null}

            <div className='grid gap-4 lg:grid-cols-2'>
              {(['errors', 'history'] as const).map((tab) => (
                <Card key={tab} className='shadow-none'>
                  <CardHeader>
                    <CardTitle className='text-base'>
                      {tab === 'errors' ? '待重试异常' : '最近同步记录'}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className='space-y-3'>
                    {data[tab].length === 0 ? (
                      <p className='text-muted-foreground'>暂无记录</p>
                    ) : (
                      data[tab].map((t) => (
                        <div
                          key={t.id}
                          className='border-border flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-xs first:border-t-0 first:pt-0'
                        >
                          <div className='space-y-0.5'>
                            <div className='flex flex-wrap items-center gap-2'>
                              <Badge variant={t.state === 'failed' ? 'destructive' : 'secondary'}>
                                {labels[t.state] ?? t.state}
                              </Badge>
                              <span className='font-medium'>
                                {labels[t.source] ?? t.source} · {t.productId || '列表'}
                              </span>
                              {t.attempts ? (
                                <span className='text-muted-foreground'>失败 {t.attempts} 次</span>
                              ) : null}
                            </div>
                            <p className='text-muted-foreground'>{t.message}</p>
                            <p className='text-muted-foreground'>
                              {new Date(t.updatedAt).toLocaleString()}
                            </p>
                          </div>
                          {t.state === 'failed' ? (
                            <Button
                              variant='outline'
                              size='sm'
                              disabled={busy}
                              onClick={() => actionMutation.mutate({ action: 'retry', id: t.id })}
                            >
                              重新入队
                            </Button>
                          ) : null}
                        </div>
                      ))
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          </>
        ) : null}
      </div>
    </PageContainer>
  );
}
