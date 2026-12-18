'use client';

import { usePathname } from 'next/navigation';
import { useMemo } from 'react';

type BreadcrumbItem = {
  title: string;
  link: string;
};

const routeMapping: Record<string, BreadcrumbItem[]> = {
  '/dashboard': [{ title: '工作台', link: '/dashboard/accounts' }],
  '/dashboard/overview': [
    { title: '工作台', link: '/dashboard/accounts' },
    { title: '业务统计', link: '/dashboard/overview' }
  ],
  '/dashboard/accounts': [
    { title: '工作台', link: '/dashboard/accounts' },
    { title: '账号管理', link: '/dashboard/accounts' },
    { title: '全部账号', link: '/dashboard/accounts' }
  ],
  '/dashboard/accounts/recycle': [
    { title: '工作台', link: '/dashboard/accounts' },
    { title: '账号管理', link: '/dashboard/accounts' },
    { title: '回收站', link: '/dashboard/accounts/recycle' }
  ],
  '/dashboard/xianyu': [
    { title: '工作台', link: '/dashboard/accounts' },
    { title: '闲鱼运营', link: '/dashboard/xianyu' },
    { title: '商品管理', link: '/dashboard/xianyu' }
  ],
  '/dashboard/xianyu/sync': [
    { title: '工作台', link: '/dashboard/accounts' },
    { title: '闲鱼运营', link: '/dashboard/xianyu' },
    { title: '同步状态', link: '/dashboard/xianyu/sync' }
  ],
  '/dashboard/xianyu/operations': [
    { title: '工作台', link: '/dashboard/accounts' },
    { title: '闲鱼运营', link: '/dashboard/xianyu' },
    { title: '操作与映射', link: '/dashboard/xianyu/operations' }
  ],
  '/dashboard/emails': [
    { title: '工作台', link: '/dashboard/accounts' },
    { title: '邮箱管理', link: '/dashboard/emails' },
    { title: '邮箱列表', link: '/dashboard/emails' }
  ],
  '/dashboard/emails/postfixes': [
    { title: '工作台', link: '/dashboard/accounts' },
    { title: '邮箱管理', link: '/dashboard/emails' },
    { title: '邮箱后缀', link: '/dashboard/emails/postfixes' }
  ],
  '/dashboard/attribute-definitions': [
    { title: '工作台', link: '/dashboard/accounts' },
    { title: '属性定义', link: '/dashboard/attribute-definitions' }
  ],
  '/dashboard/platform': [
    { title: '工作台', link: '/dashboard/accounts' },
    { title: '开放平台', link: '/dashboard/platform' }
  ],
  '/dashboard/sequence-counters': [
    { title: '工作台', link: '/dashboard/accounts' },
    { title: '序号计数器', link: '/dashboard/sequence-counters' }
  ]
};

export function useBreadcrumbs() {
  const pathname = usePathname();

  return useMemo(() => {
    if (routeMapping[pathname]) {
      return routeMapping[pathname];
    }

    if (pathname.startsWith('/dashboard/carousels/')) {
      return [
        { title: '工作台', link: '/dashboard/accounts' },
        { title: '首页轮播', link: pathname }
      ];
    }

    const segments = pathname.split('/').filter(Boolean);
    return segments.map((segment, index) => {
      const path = `/${segments.slice(0, index + 1).join('/')}`;
      return {
        title: segment === 'dashboard' ? '工作台' : segment,
        link: path
      };
    });
  }, [pathname]);
}
