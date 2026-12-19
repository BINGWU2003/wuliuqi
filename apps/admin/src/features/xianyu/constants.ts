import { EMPTY_VALUE, formatDisplayValue } from "@/lib/format";

export const XIANYU_ENDPOINT = "/api/xianyu";
export const XIANYU_SYNC_ENDPOINT = "/api/xianyu/sync";

const XIANYU_SYNC_LABELS: Record<string, string> = {
  push: "消息推送",
  incremental: "增量扫描",
  full: "全量核对",
  verify: "写入回查",
  manual: "手动核对",
  admin: "管理后台",
  api: "开放平台",
  system: "系统",
  done: "成功",
  synced: "已同步",
  verifying: "确认中",
  failed: "失败",
  queued: "等待执行",
  running: "执行中",
};

export const XIANYU_DIRECTION_LABELS: Record<string, string> = {
  in: "闲鱼 → 后台",
  out: "后台 → 闲鱼",
  system: "系统",
};

export function syncResultLabel(value?: string | null): string {
  const label = formatDisplayValue(value);
  return XIANYU_SYNC_LABELS[label] ?? label;
}

export function formatSyncCursor(cursor: number) {
  // 同步游标为 0 表示尚未扫描。
  if (!cursor) return EMPTY_VALUE;
  const date = new Date(cursor * 1000);
  return Number.isNaN(date.getTime()) ? EMPTY_VALUE : date.toLocaleString();
}
