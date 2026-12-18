import { expect, it } from "vitest";
import { openApi } from "./open-api";
it("开放 API 契约包含授权、商品审批和设备撤销", () => {
  expect(openApi.openapi).toBe("3.1.0");
  expect(openApi.paths["/products/{id}"].patch.responses).toHaveProperty("202");
  expect(openApi.paths["/oauth/token"].post.security).toEqual([]);
  expect(openApi.paths["/oauth/revoke"]).toHaveProperty("post");
  expect(JSON.stringify(openApi)).not.toContain("APP_SECRET");
});
