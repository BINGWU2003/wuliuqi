import { describe, expect, it, vi } from "vitest";

const { generateJson, listAdminGameAttributeDefinitions } = vi.hoisted(() => ({
  generateJson: vi.fn(),
  listAdminGameAttributeDefinitions: vi.fn(),
}));

vi.mock("./ai-model", () => ({ generateJson }));
vi.mock("@wuliuqi/domain", async (actual) => ({
  ...(await actual<typeof import("@wuliuqi/domain")>()),
  listAdminGameAttributeDefinitions,
}));

import { suggestAttributesForText } from "./xianyu-attributes";

const definitions = [
  {
    id: 1,
    gameKey: "codm",
    attrKey: "mythic_skins",
    label: "神话皮肤",
    type: "number" as const,
    unit: "个",
    options: [],
    enabled: true,
    sortOrder: 0,
  },
  {
    id: 2,
    gameKey: "codm",
    attrKey: "server",
    label: "大区",
    type: "select" as const,
    options: [
      { label: "QQ区", value: "qq" },
      { label: "微信区", value: "wx" },
    ],
    enabled: true,
    sortOrder: 1,
  },
];

describe("suggestAttributesForText", () => {
  it("规则已全部提取时不调用 AI 模型", async () => {
    listAdminGameAttributeDefinitions.mockResolvedValue(definitions);

    const result = await suggestAttributesForText(
      "8神话皮肤 QQ区成品号",
      "便宜出",
      true,
    );

    expect(generateJson).not.toHaveBeenCalled();
    expect(result.merged).toEqual({ mythic_skins: 8, server: "qq" });
  });

  it("规则缺失字段时调用 AI 补充并校验原文证据", async () => {
    listAdminGameAttributeDefinitions.mockResolvedValue(definitions);
    generateJson.mockResolvedValue({
      suggestions: [
        { key: "mythic_skins", value: 5, evidence: "神话满级枪共有 5 支" },
      ],
    });

    const result = await suggestAttributesForText(
      "微信区成品号",
      "神话满级枪共有 5 支，可二次",
      true,
    );

    expect(generateJson).toHaveBeenCalledOnce();
    expect(result.rules).toEqual({ server: "wx" });
    expect(result.ai).toEqual({ mythic_skins: 5 });
    expect(result.merged).toEqual({ mythic_skins: 5, server: "wx" });
  });
});
