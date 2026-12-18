import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { z } from "zod";
import { generateJson } from "./ai-model";

const send = vi.fn<typeof fetch>();
const call = () =>
  generateJson(
    "system",
    { text: "商品" },
    z.object({ value: z.number() }),
    () => ({ value: 42 }),
  );
beforeEach(() => {
  send.mockReset();
  vi.stubGlobal("fetch", send);
  vi.stubEnv("XIANYU_MOCK", undefined);
  vi.stubEnv("DATABASE_URL", undefined);
  for (const name of ["AI_PROVIDER", "AI_MODEL", "AI_API_KEY", "AI_BASE_URL"])
    vi.stubEnv(name, undefined);
  vi.stubEnv("GEMINI_API_KEY", "old-key");
  vi.stubEnv("GEMINI_CHAT_MODEL", "models/gemini-test");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it("保留旧 Gemini 环境并支持通用配置覆盖", async () => {
  const gemini = () =>
    Response.json({
      candidates: [
        {
          finishReason: "STOP",
          content: { role: "model", parts: [{ text: '{"value":1}' }] },
        },
      ],
    });
  send.mockResolvedValueOnce(gemini()).mockResolvedValueOnce(gemini());
  expect(await call()).toEqual({ value: 1 });
  expect(send).toHaveBeenCalledWith(
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-test:generateContent",
    expect.objectContaining({
      headers: expect.objectContaining({ "x-goog-api-key": "old-key" }),
    }),
  );
  vi.stubEnv("AI_PROVIDER", "gemini");
  vi.stubEnv("AI_MODEL", "other-model");
  vi.stubEnv("AI_API_KEY", "new-key");
  await call();
  expect(send.mock.calls[1]?.[0]).toContain("/models/other-model:");
  expect(JSON.stringify(send.mock.calls[1])).not.toContain("old-key");
});
it("自定义 OpenAI 兼容地址、带斜杠的模型名和 Markdown JSON", async () => {
  vi.stubEnv("AI_PROVIDER", "openai");
  vi.stubEnv("AI_BASE_URL", "https://gateway.example/api/v1/");
  vi.stubEnv("AI_MODEL", "org/model");
  vi.stubEnv("AI_API_KEY", "test-key");
  send.mockResolvedValue(
    Response.json({
      choices: [
        {
          finish_reason: "stop",
          message: { role: "assistant", content: '```json\n{"value":2}\n```' },
        },
      ],
    }),
  );
  expect(await call()).toEqual({ value: 2 });
  const [url, init] = send.mock.calls[0]!;
  expect(url).toBe("https://gateway.example/api/v1/chat/completions");
  expect(new Headers(init?.headers).get("authorization")).toBe(
    "Bearer test-key",
  );
  expect(init?.redirect).toBe("error");
  expect(init?.cache).toBe("no-store");
  const body = JSON.parse(await new Response(init?.body).text());
  expect(body).not.toHaveProperty("response_format");
  expect(body).toMatchObject({
    model: "org/model",
    messages: [
      { role: "system", content: "system" },
      { role: "user", content: JSON.stringify({ text: "商品" }) },
    ],
  });
});
it("OpenAI 默认地址请求原生 JSON Schema 并校验返回值", async () => {
  vi.stubEnv("AI_PROVIDER", "openai");
  vi.stubEnv("AI_MODEL", "test");
  vi.stubEnv("AI_API_KEY", "test-key");
  send.mockResolvedValueOnce(
    Response.json({
      choices: [
        {
          finish_reason: "stop",
          message: { role: "assistant", content: '{"value":"bad"}' },
        },
      ],
    }),
  );
  await expect(call()).rejects.toMatchObject({ code: "AI_ERROR" });
  expect(
    JSON.parse(await new Response(send.mock.calls[0]![1]?.body).text())
      .response_format,
  ).toMatchObject({
    type: "json_schema",
    json_schema: {
      schema: { type: "object", properties: { value: { type: "number" } } },
    },
  });
  expect(send).toHaveBeenCalledTimes(1);
});
it("Anthropic Messages 协议只读取文本块", async () => {
  vi.stubEnv("AI_PROVIDER", "anthropic");
  vi.stubEnv("AI_MODEL", "claude-test");
  vi.stubEnv("AI_API_KEY", "test-key");
  send.mockResolvedValue(
    Response.json({
      id: "msg_test",
      model: "claude-test",
      type: "message",
      role: "assistant",
      stop_reason: "end_turn",
      stop_sequence: null,
      usage: { input_tokens: 10, output_tokens: 5 },
      content: [
        { type: "thinking", thinking: "test", signature: "sig" },
        { type: "text", text: '{"value":3}' },
      ],
    }),
  );
  expect(await call()).toEqual({ value: 3 });
  expect(send).toHaveBeenCalledWith(
    "https://api.anthropic.com/v1/messages",
    expect.objectContaining({
      headers: expect.objectContaining({
        "x-api-key": "test-key",
        "anthropic-version": "2023-06-01",
      }),
    }),
  );
});
it("未完整配置新服务时不回退旧密钥，禁止非本机 HTTP", async () => {
  vi.stubEnv("AI_BASE_URL", "https://gateway.example/v1");
  await expect(call()).rejects.toMatchObject({ code: "AI_CONFIG" });
  vi.stubEnv("AI_PROVIDER", "openai");
  vi.stubEnv("AI_MODEL", "m");
  await expect(call()).rejects.toMatchObject({ code: "AI_CONFIG" });
  vi.stubEnv("AI_API_KEY", "test-key");
  vi.stubEnv("AI_BASE_URL", "http://gateway.example/v1");
  await expect(call()).rejects.toMatchObject({ code: "AI_CONFIG" });
  expect(send).not.toHaveBeenCalled();
});
it("允许本机免密，错误不回显响应或凭证", async () => {
  vi.stubEnv("AI_PROVIDER", "openai");
  vi.stubEnv("AI_MODEL", "local");
  vi.stubEnv("AI_BASE_URL", "http://127.0.0.1:11434/v1");
  send
    .mockResolvedValueOnce(new Response("secret", { status: 401 }))
    .mockResolvedValueOnce(
      Response.json({ choices: [{ message: { content: "{}" } }] }),
    );
  await expect(call()).rejects.toMatchObject({ code: "AI_ERROR", status: 502 });
  await expect(call()).rejects.toMatchObject({ code: "AI_ERROR" });
  expect(
    new Headers(send.mock.calls[0]?.[1]?.headers).has("authorization"),
  ).toBe(false);
  expect(send).toHaveBeenCalledTimes(2);
  expect(JSON.stringify(send.mock.calls)).not.toContain("old-key");
});
it("本机模拟库无需模型配置，绝不请求外部服务", async () => {
  vi.stubEnv("DATABASE_URL", "postgresql://localhost/wlq_mock");
  vi.stubEnv("XIANYU_MOCK", "true");
  vi.stubEnv("AI_PROVIDER", "invalid");
  expect(await call()).toEqual({ value: 42 });
  vi.stubEnv("XIANYU_MOCK", undefined);
  expect(await call()).toEqual({ value: 42 });
  expect(send).not.toHaveBeenCalled();
});
