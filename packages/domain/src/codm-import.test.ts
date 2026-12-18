import { it, expect } from "vitest";
import { extractCodmAttributes, validatedSuggestions } from "./codm-import";
const definitions = [
  {
    label: "神话皮肤",
    attrKey: "mythic_skins",
    type: "number" as const,
    enabled: true,
    options: [],
  },
  {
    label: "传说皮肤",
    attrKey: "legendary_skins",
    type: "number" as const,
    enabled: true,
    options: [],
  },
  {
    label: "段位",
    attrKey: "rank",
    type: "select" as const,
    enabled: true,
    options: [
      { label: "钻石", value: "diamond" },
      { label: "青铜", value: "bronze" },
    ],
  },
];
it("从真实定义中提取数量和选项，冲突留空", () => {
  expect(
    extractCodmAttributes(
      "１５把神话 32把传说，段位钻石，价格1800元",
      definitions,
    ),
  ).toEqual({ mythic_skins: 15, legendary_skins: 32, rank: "diamond" });
  expect(
    extractCodmAttributes(
      "神话皮肤：15，17把神话，青铜/钻石，传说：199元",
      definitions,
    ),
  ).toEqual({});
  expect(extractCodmAttributes("传说皮肤：0", definitions)).toEqual({
    legendary_skins: 0,
  });
  expect(
    extractCodmAttributes(
      "3把神话",
      definitions.map((d) => ({ ...d, enabled: false })),
    ),
  ).toEqual({});
});
it("丢弃无原文依据的 AI 数值、未知字段和非法选项", () => {
  expect(
    validatedSuggestions(
      [
        { key: "rank", value: "diamond", evidence: "钻石" },
        { key: "legendary_skins", value: 1, evidence: "11把传说" },
        { key: "email", value: "x", evidence: "钻石" },
        { key: "rank", value: "admin", evidence: "钻石" },
      ],
      definitions,
      "11把传说，钻石",
    ),
  ).toEqual({ rank: "diamond" });
});
