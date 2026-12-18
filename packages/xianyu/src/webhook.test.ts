import { expect, it, vi, afterEach } from "vitest";
import { sign, verifyNotification } from "./index";
afterEach(() => {
  vi.unstubAllEnvs();
});
it("按原文验签，保留长编号，拒绝篡改、错误应用和超时重放", () => {
  vi.stubEnv("DATABASE_URL", "postgres://127.0.0.1/test_mock");
  vi.stubEnv("XIANYU_MOCK", "true");
  const now = 1800000000;
  for (const field of ["modify_time", "task_time"]) {
    const body =
      '{"product_id":9123456789123456789,"' + field + '":1800000000}';
    const query = new URLSearchParams({
      appid: "mock",
      timestamp: String(now),
      sign: sign("mock", "mock", String(now), body),
    });
    expect(verifyNotification(query, body, now).productId).toBe(
      "9123456789123456789",
    );
    expect(() => verifyNotification(query, body + " ", now)).toThrow();
    expect(() => verifyNotification(query, body, now + 301)).toThrow();
    query.set("appid", "invalid");
    expect(() => verifyNotification(query, body, now)).toThrow();
  }
});
