import { it, expect, describe } from "vitest";
import {
  itemIdFromLink,
  listingDifferences,
  type RemoteListing,
} from "./xianyu";
const item: RemoteListing = {
  itemId: "100",
  productId: "2",
  updated: 1,
  shop: { id: "3", name: "s", username: "u", valid: true },
  status: 22,
  title: "CODM",
  description: "a\nb",
  priceCents: 1010,
  images: ["a", "b"],
};
const local = {
  title: "CODM",
  describe: "a<br>b",
  images: ["a", "b"],
  price: "10.10",
  status: 1,
};
describe("闲鱼关联", () => {
  it("只从受支持的商品链接提取唯一的完整 ID", () => {
    expect(
      itemIdFromLink("https://www.goofish.com/item?x=2&id=9007199254740993"),
    ).toBe("9007199254740993");
    for (const link of [
      null,
      "bad",
      "https://example.com/item?id=1",
      "https://www.goofish.com/item?id=1&id=1",
      "https://www.goofish.com/item?id=1a",
      "https://www.goofish.com/profile?id=1",
    ])
      expect(itemIdFromLink(link)).toBeNull();
  });
  it("以分为单位比较价格，识别图片顺序和售出状态", () => {
    expect(listingDifferences(item, local)).toEqual([]);
    expect(
      listingDifferences(
        { ...item, status: 33, priceCents: 1009, images: ["b", "a"] },
        local,
      ),
    ).toEqual(["图片", "售价", "状态"]);
    expect(
      listingDifferences({ ...item, status: 33 }, { ...local, status: 3 }),
    ).toEqual([]);
    expect(listingDifferences({ ...item, status: 999 }, local)).toEqual([
      "状态",
    ]);
  });
});
