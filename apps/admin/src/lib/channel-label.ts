const labels: Record<string, string> = {
  unlinked: "未关联",
  external: "仅外链",
  delete_unknown: "删除待核实",
  delete_rejected: "删除失败",
  remote_deleted: "待完成本地删除",
  sold_out: "售罄待核实",
  queued: "待同步",
  running: "同步中",
  creating: "创建中",
  unknown: "结果未知",
  pending: "待确认",
  conflict: "有冲突",
  failed: "失败",
  offline: "已下架",
  matched: "已关联",
  confirmed: "成功",
  draft: "草稿",
  cancelled: "已取消",
  done: "完成",
};
export function channelLabel(state?: string) {
  return state ? (labels[state] ?? state) : "—";
}
