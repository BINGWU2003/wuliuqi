import { generateText, NoObjectGeneratedError, Output } from "ai";
import { createAnthropic } from "@ai-sdk/anthropic";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { mockEnabled } from "@wuliuqi/xianyu";
import { z } from "zod";
import { DomainError } from "@wuliuqi/domain";

const defaults = {
  openai: "https://api.openai.com/v1",
  anthropic: "https://api.anthropic.com/v1",
  gemini: "https://generativelanguage.googleapis.com/v1beta",
};
type Protocol = keyof typeof defaults;
type Config = { protocol: Protocol; model: string; base: string; key: string };

function configError(): never {
  throw new DomainError(
    "AI_CONFIG",
    "请检查后台 AI_PROVIDER、AI_MODEL、AI_BASE_URL 和 AI_API_KEY 配置",
    503,
  );
}

function readConfig(): Config {
  const { AI_PROVIDER, AI_MODEL, AI_BASE_URL, AI_API_KEY } = process.env;
  // Never send legacy credentials to a newly configured endpoint.
  const legacy = ![AI_PROVIDER, AI_MODEL, AI_BASE_URL, AI_API_KEY].some((v) =>
    v?.trim(),
  );
  const protocol = legacy ? "gemini" : AI_PROVIDER?.trim().toLowerCase();
  if (
    protocol !== "openai" &&
    protocol !== "anthropic" &&
    protocol !== "gemini"
  )
    configError();
  const key = (legacy ? process.env.GEMINI_API_KEY : AI_API_KEY)?.trim() ?? "";
  const name = (legacy ? process.env.GEMINI_CHAT_MODEL : AI_MODEL)?.trim();
  if (!name) configError();
  const model = protocol === "gemini" ? name.replace(/^models\//, "") : name;
  if (protocol === "gemini" && !/^[\w-][\w.-]*$/.test(model)) configError();
  const base = AI_BASE_URL?.trim() || defaults[protocol];
  if (!URL.canParse(base)) configError();
  const url = new URL(base);
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    (url.protocol !== "https:" && !(local && url.protocol === "http:")) ||
    (!key && !(local && protocol === "openai"))
  )
    configError();
  return { protocol, key, model, base: url.href.replace(/\/+$/, "") };
}

// Pass the transport explicitly so providers cannot follow redirects with credentials.
const transport: typeof fetch = (url, init) =>
  fetch(url, { ...init, redirect: "error", cache: "no-store" });

function configuredModel({ protocol, base: baseURL, key, model }: Config) {
  const options = { baseURL, apiKey: key, fetch: transport };
  switch (protocol) {
    case "gemini":
      return createGoogleGenerativeAI(options)(model);
    case "anthropic":
      return createAnthropic(options)(model);
    case "openai":
      return createOpenAICompatible({
        ...options,
        name: "openai-compatible",
        apiKey: key || undefined,
        supportsStructuredOutputs: true,
        // Third-party gateways may reject response_format. Still validate locally.
        transformRequestBody:
          baseURL === defaults.openai
            ? undefined
            : (body) => {
                const request = { ...body };
                delete request.response_format;
                return request;
              },
      }).chatModel(model);
  }
}

function mockModel(result: unknown) {
  return createOpenAICompatible({
    name: "local-mock",
    supportsStructuredOutputs: true,
    baseURL: "https://mock.invalid/v1",
    fetch: async () =>
      Response.json({
        choices: [
          {
            index: 0,
            finish_reason: "stop",
            message: {
              role: "assistant",
              content: JSON.stringify(result),
            },
          },
        ],
      }),
  }).chatModel("mock");
}

export async function generateJson<T>(
  system: string,
  input: unknown,
  schema: z.ZodType<T>,
  mockResult: () => T,
): Promise<T> {
  const model = mockEnabled()
    ? mockModel(mockResult())
    : configuredModel(readConfig());
  try {
    const { output } = await generateText({
      model,
      system,
      prompt: JSON.stringify(input),
      output: Output.object({ schema }),
      maxOutputTokens: 2048,
      maxRetries: 0,
      abortSignal: AbortSignal.timeout(15000),
    });
    return output;
  } catch (error) {
    // Some compatible endpoints wrap valid JSON in a Markdown code fence.
    if (NoObjectGeneratedError.isInstance(error)) {
      const fenced = error.text
        ?.trim()
        .match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
      if (fenced) {
        try {
          return schema.parse(JSON.parse(fenced[1]!));
        } catch {
          // Keep malformed responses out of the public error.
        }
      }
    }
    throw new DomainError(
      "AI_ERROR",
      "模型请求失败或返回格式异常，请检查模型配置或稍后重试",
      502,
    );
  }
}
