import { NextRequest } from "next/server";
import { it, expect } from "vitest";
import { platformOrigin } from "./platform-origin";

it("回环地址保留浏览器 Host，线上域名不接受 Host 或 Origin 替换", () => {
  const local = new NextRequest("http://localhost:3001/api/platform", {
    headers: { host: "127.0.0.1:3001" },
  });
  expect(platformOrigin(local)).toBe("http://127.0.0.1:3001");
  const deployed = new NextRequest("https://admin.example.com/api/platform", {
    headers: { host: "127.0.0.1:3001", origin: "https://external.example" },
  });
  expect(platformOrigin(deployed)).toBe("https://admin.example.com");
});
