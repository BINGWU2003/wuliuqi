'use client';

import Image from 'next/image';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { Icons } from '@/components/icons';
import { ThemeModeToggle } from '@/components/themes/theme-mode-toggle';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { LoadingButton } from '@/components/ui/loading-button';
import { login } from '@/lib/client-api';
import { errorMessage } from '@/lib/feedback';

export function SignInView() {
  const [year] = useState(() => new Date().getFullYear());
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;

    setLoading(true);
    try {
      await login(email, password);
      const rawRedirect = searchParams.get('redirect') || '/dashboard/accounts';
      const target = new URL(rawRedirect, location.origin);
      const nextUrl =
        target.origin === location.origin && !target.pathname.startsWith('//')
          ? target.pathname + target.search
          : '/dashboard/accounts';
      router.replace(nextUrl);
      router.refresh();
    } catch (submitError) {
      toast.error(errorMessage(submitError, '登录失败，请检查账号和密码'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className='relative grid min-h-dvh lg:grid-cols-2'>
      <div className='bg-zinc-950 text-zinc-50 relative hidden flex-col justify-between overflow-hidden p-10 lg:flex'>
        <div
          aria-hidden='true'
          className='pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(255,255,255,0.12),transparent_45%),radial-gradient(circle_at_bottom_right,rgba(255,255,255,0.08),transparent_45%)]'
        />
        <div className='relative z-10 flex items-center gap-3'>
          <Image
            src='/icon.svg'
            alt='五六七管理端'
            width={36}
            height={36}
            priority
            unoptimized
            className='size-9 shrink-0 rounded-lg ring-1 ring-white/15'
          />
          <div>
            <div className='text-base font-semibold tracking-tight'>五六七管理端</div>
            <div className='text-xs text-zinc-400'>运营控制台</div>
          </div>
        </div>

        <div className='relative z-10 max-w-md space-y-4'>
          <div className='inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs text-zinc-300'>
            <Icons.shield className='size-3.5' />
            内部运营与数据中心
          </div>
          <h1 className='text-3xl font-semibold tracking-tight text-balance'>
            统一管理账号库存、闲鱼渠道、邮箱资产与开放平台。
          </h1>
          <p className='text-sm leading-6 text-zinc-400'>
            支持多套主题、快捷命令面板与实时同步状态追踪，让日常运营更高效清晰。
          </p>
        </div>

        <div className='relative z-10 text-xs text-zinc-500'>
          © {year} 五六七管理端 · 仅限授权管理员登录
        </div>
      </div>

      <div className='bg-background relative flex items-center justify-center p-6 sm:p-10'>
        <div className='absolute top-4 right-4'>
          <ThemeModeToggle />
        </div>

        <div className='w-full max-w-sm space-y-6'>
          <div className='flex items-center gap-2.5 lg:hidden'>
            <Image
              src='/icon.svg'
              alt='五六七管理端'
              width={36}
              height={36}
              priority
              unoptimized
              className='size-9 shrink-0 rounded-lg'
            />
            <div>
              <div className='text-base font-semibold'>五六七管理端</div>
              <div className='text-muted-foreground text-xs'>运营控制台</div>
            </div>
          </div>

          <Card className='shadow-sm'>
            <CardHeader>
              <CardTitle className='text-xl'>管理员登录</CardTitle>
              <CardDescription>使用管理员邮箱与密码登录五六七管理端</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className='space-y-4'>
                <FieldGroup>
                  <Field>
                    <FieldLabel htmlFor='signin-email'>邮箱</FieldLabel>
                    <Input
                      id='signin-email'
                      autoComplete='email'
                      disabled={loading}
                      inputMode='email'
                      placeholder='admin@example.com'
                      required
                      type='email'
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor='signin-password'>密码</FieldLabel>
                    <Input
                      id='signin-password'
                      autoComplete='current-password'
                      disabled={loading}
                      placeholder='请输入密码'
                      required
                      type='password'
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                    />
                  </Field>
                </FieldGroup>
                <LoadingButton className='w-full' loading={loading} type='submit'>
                  {loading ? '登录中...' : '登录'}
                </LoadingButton>
              </form>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
