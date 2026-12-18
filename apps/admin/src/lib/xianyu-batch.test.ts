import { it, expect, vi } from "vitest";
import { importCatalog } from "./xianyu-batch";
const items = Array.from({ length: 101 }, (_, i) => ({
  product_id: String(i + 1),
  update_time: 12,
}));
it("跨页去重并隔离个别商品失败，保留重试信息", async () => {
  const stage = vi.fn(async (item: (typeof items)[number]) => {
    if (item.product_id === "2") throw Error("未授权");
    return item.product_id === "1";
  });
  const result = await importCatalog(
    async (page) => ({
      list: page === 1 ? items.slice(0, 100) : items.slice(99),
      count: 101,
    }),
    stage,
    () => {},
    () => false,
    0,
  );
  expect(stage).toHaveBeenCalledTimes(101);
  expect(result).toMatchObject({
    processed: 101,
    conflicts: 1,
    failures: [{ item: items[1], message: "未授权" }],
    partial: false,
  });
});
it("停止后不再请求下一件商品", async () => {
  let stop = false;
  const result = await importCatalog(
    async () => ({ list: items, count: 101 }),
    async () => {
      stop = true;
      return false;
    },
    () => {},
    () => stop,
    0,
  );
  expect(result).toMatchObject({ processed: 1, partial: true });
});
