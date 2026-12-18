"use client";

import {
  ACCOUNT_STATUS,
  ACCOUNT_STATUS_LABELS,
  EMAIL_BIND_STATUS,
} from "@wuliuqi/types";
import type { AccountStatus, EmailBindStatus } from "@wuliuqi/types";
import { Badge } from "@/components/ui/badge";

export function AccountStatusBadge({ status }: { status: AccountStatus }) {
  if (status === ACCOUNT_STATUS.listed) {
    return (
      <Badge
        variant="default"
        className="bg-emerald-600 text-white hover:bg-emerald-600/90 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/30"
      >
        {ACCOUNT_STATUS_LABELS[status]}
      </Badge>
    );
  }

  if (status === ACCOUNT_STATUS.sold) {
    return (
      <Badge
        variant="secondary"
        className="bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30"
      >
        {ACCOUNT_STATUS_LABELS[status]}
      </Badge>
    );
  }

  return (
    <Badge variant="outline">
      {ACCOUNT_STATUS_LABELS[status] ?? "未知状态"}
    </Badge>
  );
}

export function EmailStatusBadge({ status }: { status: EmailBindStatus }) {
  if (status === EMAIL_BIND_STATUS.bound) {
    return (
      <Badge
        variant="default"
        className="bg-emerald-600 text-white hover:bg-emerald-600/90 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/30"
      >
        已绑定
      </Badge>
    );
  }

  return <Badge variant="outline">未绑定</Badge>;
}
