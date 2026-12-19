import { NextRequest } from "next/server";
import { beforeEach, expect, it, vi } from "vitest";
import { POST as create } from "@/app/api/accounts/route";
import { PATCH as update } from "@/app/api/accounts/[id]/route";
import { POST as act } from "@/app/api/xianyu/route";
import {
  createXianyuProduct,
  updateXianyuProduct,
  restockAndPublish,
  resumePublication,
  verifyProductNow,
  resolveReview,
} from "@wuliuqi/domain";

vi.mock("@/lib/session", () => ({
  requireAdminSession: async () => ({ id: 7 }),
}));
vi.mock("@/lib/xianyu", () => ({}));
vi.mock("@/lib/xianyu-attributes", () => ({}));
vi.mock("@wuliuqi/domain", () => ({
  createXianyuProduct: vi.fn(),
  updateXianyuProduct: vi.fn(),
  restockAndPublish: vi.fn(),
  resumePublication: vi.fn(),
  verifyProductNow: vi.fn(),
  resolveReview: vi.fn(),
}));

beforeEach(() => {
  vi.clearAllMocks();
});

const version = "2026-12-19T12:00:00.000Z";
const schedule = "2099-01-01 10:00:00";
const requestId = "844a6f20-d9d5-47bd-a079-765a8f065974";
function request(input: object, method = "POST") {
  return new NextRequest("https://example.com/api", {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
  });
}

it("拒绝旧版核对和批量修复请求", async () => {
  expect(
    (await act(request({ action: "inspect", id: 1, live: true }))).status,
  ).toBe(400);
  const batch = {
    action: "batch",
    operation: "repair",
    items: [{ id: 1, version, digest: "a".repeat(64) }],
  };
  expect((await act(request(batch))).status).toBe(400);
});

it("旧版定时请求不会被当成立即上架执行", async () => {
  const product = {
    shopId: "1",
    title: "商品",
    description: "详情",
    images: ["image"],
    price: 10,
    schedule,
  };
  expect((await create(request(product))).status).toBe(400);
  expect(
    (
      await update(request({ schedule, status: 1 }, "PATCH"), {
        params: Promise.resolve({ id: "1" }),
      })
    ).status,
  ).toBe(400);
  expect(
    (await act(request({ action: "restock", id: 1, version, schedule })))
      .status,
  ).toBe(400);
  expect(
    (await act(request({ action: "resume", id: requestId, schedule }))).status,
  ).toBe(400);
  for (const operation of [
    createXianyuProduct,
    updateXianyuProduct,
    restockAndPublish,
    resumePublication,
  ]) {
    expect(operation).not.toHaveBeenCalled();
  }
});

it("恢复旧记录时保留原操作，只有显式选择立即上架才清除排期", async () => {
  const resume = { action: "resume", id: requestId };
  await act(request(resume));
  expect(resumePublication).toHaveBeenLastCalledWith(
    requestId,
    "admin/7",
    resume,
  );
  const now = { ...resume, schedule: null };
  await act(request(now));
  expect(resumePublication).toHaveBeenLastCalledWith(requestId, "admin/7", now);
});

it("仍可立即同步、解除成交提醒和恢复库存上架", async () => {
  await act(request({ action: "verify", accountId: 1 }));
  expect(verifyProductNow).toHaveBeenCalledWith(1, 7);
  await act(
    request({
      action: "review",
      id: 1,
      version,
      decision: "dismiss",
      reason: "临时下架",
    }),
  );
  expect(resolveReview).toHaveBeenCalledWith(
    1,
    7,
    "dismiss",
    "临时下架",
    version,
  );
  await act(request({ action: "restock", id: 1, version }));
  expect(restockAndPublish).toHaveBeenCalledWith(1, version, 7);
});
