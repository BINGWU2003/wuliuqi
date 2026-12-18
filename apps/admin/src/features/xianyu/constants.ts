export const XIANYU_ENDPOINT = "/api/xianyu";
export const XIANYU_SYNC_ENDPOINT = "/api/xianyu/sync";

export const XIANYU_PRODUCT_STATUS_LABELS: Record<number, string> = {
  [-1]: "已删除",
  21: "待发布",
  22: "销售中",
  23: "已售罄",
  31: "已下架",
  33: "售出下架",
  36: "自动下架",
};

export const XIANYU_PRODUCT_SOURCE_LABELS: Record<number, string> = {
  0: "管家创建",
  1: "闲鱼同步",
  2: "接口创建",
  3: "批量导入",
  4: "商品采集",
};

export const XIANYU_STAGED_STATE_LABELS: Record<string, string> = {
  pending: "待审核",
  conflict: "冲突",
  imported: "已入库",
};

export const XIANYU_SYNC_LABELS: Record<string, string> = {
  mapping: "关联复核",
  title: "标题",
  description: "描述",
  images: "图片",
  priceCents: "售价（分）",
  status: "状态",
  push: "消息推送",
  incremental: "增量扫描",
  full: "全量核对",
  publication: "后台发布",
  resolve: "人工裁决",
  done: "完成",
  failed: "失败",
  queued: "等待执行",
  running: "执行中",
  skipped: "已跳过",
  conflict: "冲突",
};

export const XIANYU_CONFLICT_FIELDS = [
  "title",
  "description",
  "images",
  "priceCents",
  "status",
] as const;

export const XIANYU_PUBLICATION_PROGRESS_LABELS: Record<string, string> = {
  queued: "等待提交",
  running: "处理中",
  creating: "正在创建",
  pending: "等待平台确认",
  confirmed: "已确认",
  failed: "失败",
  conflict: "待核对",
  unknown: "创建结果未知",
};

export const XIANYU_DIRECTION_LABELS: Record<string, string> = {
  in: "闲鱼 → 后台",
  out: "后台 → 闲鱼",
  system: "系统",
};

export function formatXianyuConflictValue(row: unknown, key: string): string {
  const value = (row as Record<string, unknown>)[key];
  if (key === "status") {
    return value === 22 ? "在售" : "下架";
  }
  if (key === "priceCents" && typeof value === "number") {
    return `¥${(value / 100).toFixed(2)}`;
  }
  if (Array.isArray(value)) {
    return value.length > 0 ? `共 ${value.length} 张图片` : "无图片";
  }
  if (value === null || value === undefined || value === "") {
    return "—";
  }
  if (typeof value === "object") {
    return JSON.stringify(value);
  }
  if (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  ) {
    return String(value);
  }
  return "—";
}
