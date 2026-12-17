import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { proxy } from "../proxy";

describe("账号 API 的游戏参数", () => {
  it.each(["?game_key=legacy", "?game_key=codm&game_key=legacy"])(
    "拒绝失效的游戏参数 %s",
    (query) => {
      const request = new NextRequest(
        "https://example.com/api/accounts/1" + query,
        { method: "DELETE" },
      );
      expect(proxy(request).status).toBe(404);
    },
  );
  it.each(["", "?game_key=codm"])("允许 CODM 请求 %s 继续鉴权", (query) => {
    expect(
      proxy(
        new NextRequest("https://example.com/api/accounts/1" + query),
      ).headers.get("x-middleware-next"),
    ).toBe("1");
  });
});
