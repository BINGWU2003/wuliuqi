export type BatchItem = { product_id: string; update_time: number };
export type BatchProgress = {
  processed: number;
  total: number;
  conflicts: number;
  failures: { item: BatchItem; message: string }[];
  partial: boolean;
};
export async function importCatalog(
  load: (page: number) => Promise<{ list: BatchItem[]; count: number }>,
  stage: (item: BatchItem) => Promise<boolean>,
  progress: (value: BatchProgress) => void,
  stopped: () => boolean,
  delay = 300,
) {
  const seen = new Set<string>();
  const result: BatchProgress = {
    processed: 0,
    total: 0,
    conflicts: 0,
    failures: [],
    partial: false,
  };
  const report = () => progress({ ...result, failures: [...result.failures] });
  for (let page = 1; page <= 100; page++) {
    if (stopped()) break;
    const { list, count } = await load(page);
    result.total = count;
    report();
    for (const item of list) {
      if (stopped()) break;
      if (seen.has(item.product_id)) continue;
      seen.add(item.product_id);
      if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
      if (stopped()) break;
      try {
        if (await stage(item)) result.conflicts++;
      } catch (error) {
        result.failures.push({
          item,
          message: error instanceof Error ? error.message : "导入失败",
        });
      }
      result.processed++;
      report();
    }
    if (page * 100 >= count || !list.length) break;
  }
  result.partial = result.processed < result.total;
  report();
  return result;
}
