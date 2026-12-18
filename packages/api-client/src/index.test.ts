import { expect, it, vi } from "vitest";
import { createClient } from "./index";
it("只向后台发送令牌，登录不携带旧令牌，不跟随重定向", async () => {
  expect(() => createClient("http://example.org")).toThrow();
  const send = vi.fn<typeof fetch>(async () => Response.json({}));
  const sdk = createClient("https://admin.invalid", "demo", send);
  await sdk.device("test");
  expect(send.mock.calls[0]?.[1]?.headers).not.toHaveProperty("Authorization");
  await sdk.edit(3, { version: "v", patch: { price: 100 } });
  expect(send.mock.calls[1]).toMatchObject([
    "https://admin.invalid/api/v1/products/3",
    {
      method: "PATCH",
      headers: { Authorization: "Bearer demo" },
      redirect: "error",
    },
  ]);
  send.mockResolvedValueOnce(
    Response.json({ error: "authorization_pending" }, { status: 400 }),
  );
  await expect(sdk.me()).rejects.toMatchObject({
    code: "authorization_pending",
  });
});
