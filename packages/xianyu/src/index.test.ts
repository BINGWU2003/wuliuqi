import { describe, expect, it, vi } from "vitest";
import { createXianyuClient, sign } from "./index";
import { createHash } from "node:crypto";

describe("闲管家只读 SDK", () => {
  it("使用秒级时间戳和实际发送的正文签名，不发送应用密钥", async () => {
    const send = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        Response.json({ code: 0, data: { list: null, count: 0 } }),
      );
    const client = createXianyuClient("test-key", "test-secret", send);
    expect(await client.products(2, 10)).toEqual({ list: [], count: 0 });
    const [url, init] = send.mock.calls[0]!;
    const query = new URL(url instanceof Request ? url.url : url).searchParams;
    const body = '{"page_no":2,"page_size":10}';
    expect(init?.body).toBe(body);
    expect(query.get("timestamp")).toMatch(/^\d{10}$/);
    const hash = (text: string) => createHash("md5").update(text).digest("hex");
    expect(query.get("sign")).toBe(
      hash(
        ["test-key", hash(body), query.get("timestamp"), "test-secret"].join(
          ",",
        ),
      ),
    );
    expect(JSON.stringify([url, init])).not.toContain("test-secret");
    expect(sign("a", "b", "1", "{}")).not.toBe(sign("a", "b", "1", ""));
  });
  it("保留 JSON 中未经引号包裹的 64 位商品编号", async () => {
    const send = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        new Response(
          '{"code":0,"data":{"product_id":9007199254740993,"title":"CODM","price":18800,"stock":1,"update_time":1,"product_status":22,"publish_shop":[{"item_id":9007199254740995,"user_name":"seller"}]}}',
        ),
      );
    const result = await createXianyuClient("a", "b", send).detail(
      "9007199254740993",
    );
    expect(result.product_id).toBe("9007199254740993");
    expect(result.publish_shop?.[0]?.item_id).toBe("9007199254740995");
    expect(send.mock.calls[0]?.[1]?.body).toBe(
      '{"product_id":9007199254740993}',
    );
  });
  it("拒绝非法页码和商品编号", async () => {
    const send = vi.fn<typeof fetch>();
    const sdk = createXianyuClient("a", "b", send);
    await expect(sdk.detail("12,3")).rejects.toThrow();
    await expect(sdk.products(101)).rejects.toThrow();
    expect(send).not.toHaveBeenCalled();
  });
  it("不回显平台错误详情或请求地址", async () => {
    const sdk = createXianyuClient("a", "secret", async () =>
      Response.json({ code: 401, msg: "secret" }),
    );
    await expect(sdk.shops()).rejects.toThrow(/^闲鱼接口返回错误码 401$/);
    const offline = createXianyuClient("a", "secret", async () => {
      throw Error("secret");
    });
    await expect(offline.shops()).rejects.toThrow(
      /^闲鱼连接失败或返回格式异常/,
    );
  });
});
