import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { suggestAttributes } from "./xianyu-attributes";

const staged = vi.hoisted(() => vi.fn());
vi.mock("@wuliuqi/domain", async (original) => ({
  ...(await original<typeof import("@wuliuqi/domain")>()),
  stagedAttributeInput: staged,
}));

const fields = ["神话皮肤", "传说皮肤"].map((label, i) => ({
  label,
  attrKey: i ? "legendary_skins" : "mythic_skins",
  enabled: true,
  type: "number",
  options: [],
  internal: "private",
}));
const send = vi.fn<typeof fetch>();
const suggest = () => suggestAttributes("90001", "v1");
beforeEach(() => {
  send.mockReset();
  vi.stubGlobal("fetch", send);
  staged.mockResolvedValue({
    text: "15把神话，传说皮肤共32把",
    definitions: fields,
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it("模型只补充规则未识别的字段", async () => {
  vi.stubEnv("AI_PROVIDER", "openai");
  vi.stubEnv("AI_MODEL", "test");
  vi.stubEnv("AI_API_KEY", "test");
  vi.stubEnv("AI_BASE_URL", "https://example.invalid/v1");
  send.mockResolvedValueOnce(
    Response.json({
      choices: [
        {
          finish_reason: "stop",
          message: {
            role: "assistant",
            content: JSON.stringify({
              suggestions: [
                {
                  key: "legendary_skins",
                  value: 32,
                  evidence: "传说皮肤共32把",
                },
              ],
            }),
          },
        },
      ],
    }),
  );
  expect(await suggest()).toEqual({ legendary_skins: 32 });
});
it("规则已覆盖全部字段时无需配置模型", async () => {
  staged.mockResolvedValue({ text: "15把神话，32把传说", definitions: fields });
  expect(await suggest()).toEqual({});
  expect(send).not.toHaveBeenCalled();
});
it("仅传递待补属性和公开文本，忽略虚构证据、未知字段与覆盖规则的建议", async () => {
  vi.stubEnv("AI_PROVIDER", "openai");
  vi.stubEnv("AI_MODEL", "test");
  vi.stubEnv("AI_API_KEY", "test");
  vi.stubEnv("AI_BASE_URL", "https://example.invalid/v1");
  send.mockResolvedValueOnce(
    Response.json({
      choices: [
        {
          finish_reason: "stop",
          message: {
            role: "assistant",
            content: JSON.stringify({
              suggestions: [
                { key: "mythic_skins", value: 32, evidence: "传说皮肤共32把" },
                {
                  key: "legendary_skins",
                  value: 33,
                  evidence: "传说皮肤共33把",
                },
                { key: "price", value: 15, evidence: "15把神话" },
              ],
            }),
          },
        },
      ],
    }),
  );
  expect(await suggest()).toEqual({});
  const body = JSON.parse(
    await new Response(send.mock.calls[0]![1]?.body).text(),
  );
  expect(JSON.parse(body.messages.at(-1).content)).toEqual({
    text: "15把神话，传说皮肤共32把",
    fields: [
      {
        label: "传说皮肤",
        attrKey: "legendary_skins",
        type: "number",
        options: [],
      },
    ],
  });
});
