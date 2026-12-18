const labels: Record<string, string> = {
  unlinked: "未关联",
  external: "仅外链",
  queued: "待提交",
  running: "处理中",
  creating: "创建中",
  unknown: "结果未知",
  pending: "待确认",
  conflict: "有冲突",
  failed: "失败",
  offline: "已下架",
  matched: "已关联",
  confirmed: "已确认",
  draft: "草稿",
  cancelled: "已取消",
  done: "完成",
};
export function channelLabel(state?: string) {
  return state ? (labels[state] ?? state) : "未关联";
}
