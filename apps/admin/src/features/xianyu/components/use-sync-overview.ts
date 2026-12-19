"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { syncOverview } from "@wuliuqi/domain";
import { useEffect, useRef } from "react";
import { requestJson } from "@/lib/client-api";
import { XIANYU_SYNC_ENDPOINT } from "../constants";

export type SyncData = Awaited<ReturnType<typeof syncOverview>>;
export const overviewKey = ["xianyu", "sync", "overview"] as const;

function needsRefresh(data?: SyncData) {
  return (
    !!data?.options.enabled && (data.verifyingCount > 0 || data.queued > 0)
  );
}

export function useSyncOverview() {
  const queryClient = useQueryClient();
  const syncQuery = useQuery({
    queryKey: overviewKey,
    queryFn: () =>
      requestJson<SyncData>(`${XIANYU_SYNC_ENDPOINT}?view=overview`),
    refetchInterval: (query) =>
      needsRefresh(query.state.data) ? 15000 : false,
  });

  // 由概况统一驱动刷新，最后一项完成时也更新当前表格。
  const refreshing = needsRefresh(syncQuery.data);
  const wasRefreshing = useRef(false);
  useEffect(() => {
    if (wasRefreshing.current) {
      void queryClient.invalidateQueries({ queryKey: ["xianyu", "details"] });
      void queryClient.invalidateQueries({ queryKey: ["xianyu", "logs"] });
      void queryClient.invalidateQueries({ queryKey: ["xianyu", "alerts"] });
    }
    wasRefreshing.current = refreshing;
  }, [queryClient, refreshing, syncQuery.dataUpdatedAt]);

  return syncQuery;
}
