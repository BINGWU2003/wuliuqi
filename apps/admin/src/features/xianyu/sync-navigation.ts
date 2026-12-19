import type { DetailView } from "./sync-actions";

export const alertViews = ["alerts", "allAlerts"] as const;
export const taskViews = ["queue", "verifying", "failed"] as const;

export const syncDetailHrefs = {
  alerts: "/dashboard/xianyu/alerts",
  allAlerts: "/dashboard/xianyu/alerts?tab=allAlerts",
  queue: "/dashboard/xianyu/tasks",
  verifying: "/dashboard/xianyu/tasks?tab=verifying",
  failed: "/dashboard/xianyu/tasks?tab=failed",
} as const satisfies Record<DetailView, string>;

export function legacySyncHref(search: string, hash: string) {
  const params = new URLSearchParams(search);
  const tab =
    hash === "#alerts" || hash === "#queue" ? hash.slice(1) : params.get("tab");
  const view = [...alertViews, ...taskViews].find((value) => value === tab);
  if (!view) return null;
  const url = new URL(syncDetailHrefs[view], "https://localhost");
  for (const key of ["detailPage", "detailLimit"]) {
    const value = params.get(key);
    if (value) url.searchParams.set(key, value);
  }
  return url.pathname + url.search;
}
