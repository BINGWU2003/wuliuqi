import { it, expect } from "vitest";
import { createHash } from "node:crypto";
import { prisma } from "@wuliuqi/db";
import {
  prepareLogin,
  pendingLogin,
  resumeLogin,
  editPermissions,
  authorizeBrowser,
  exchangeToken,
  issueDeviceCode,
  reviewDevice,
  bearer,
  revokeDevice,
  platformOverview,
  manageMember,
} from "./platform";
import {
  openCreate,
  openProduct,
  checkChanges,
  submitChanges,
  decideChanges,
  approvalStatus,
} from "./open-products";
it.skipIf(process.env.XIANYU_LOCAL_TEST !== "1")(
  "授权码和设备码、令牌轮换、按本人审批、批量回滚与审计",
  async () => {
    expect(new URL(process.env.DATABASE_URL!).hostname).toBe("127.0.0.1");
    expect(await prisma.user.count()).toBe(0);
    const { id } = await prisma.user.create({
      data: { name: "admin", email: "admin@example.com", password: "test" },
    });
    const client_id = "wuliuqi-cli",
      code_verifier = "a".repeat(43);
    const request = {
      client_id,
      device_name: "demo",
      response_type: "code",
      redirect_uri: "http://127.0.0.1:8765/callback",
      state: "state".repeat(6),
      code_challenge_method: "S256",
      code_challenge: createHash("sha256")
        .update(code_verifier)
        .digest("base64url"),
    } as const;
    await expect(
      authorizeBrowser(
        id,
        { ...request, redirect_uri: "https://example.org/callback" },
        true,
        false,
      ),
    ).rejects.toThrow();
    const url = new URL(
      await authorizeBrowser(id, request, true, [
        "products",
        "edit",
        "publish",
        "price",
        "delete",
        "batch",
      ]),
    );
    expect(url.searchParams.get("state")).toBe(request.state);
    const grant = {
      client_id,
      grant_type: "authorization_code",
      code: url.searchParams.get("code")!,
      redirect_uri: request.redirect_uri,
      code_verifier,
    } as const;
    await expect(
      exchangeToken({ ...grant, code_verifier: "b".repeat(43) }),
    ).rejects.toThrow();
    const tokens = await exchangeToken(grant);
    await expect(exchangeToken(grant)).rejects.toThrow();
    const refresh = {
      client_id,
      grant_type: "refresh_token",
      refresh_token: tokens.refresh_token,
    } as const;
    const next = await exchangeToken(refresh);
    await expect(exchangeToken(refresh)).rejects.toThrow();
    await expect(bearer("Bearer " + tokens.access_token)).rejects.toThrow();
    const who = await bearer("Bearer " + next.access_token);
    expect(who.privateRead).toBe(false);
    expect(await prepareLogin(who, request)).toEqual({ prepared: true });
    expect(await pendingLogin(id + 1, request)).toBeNull();
    expect(
      await pendingLogin(id, { ...request, state: "x".repeat(30) }),
    ).toBeNull();
    expect((await pendingLogin(id, request))?.id).toBe(who.deviceId);
    await expect(
      resumeLogin(id, request, who.deviceId, ["cost"]),
    ).rejects.toThrow();
    expect(
      new URL(await resumeLogin(id, request, who.deviceId)).searchParams.get(
        "resumed",
      ),
    ).toBe(who.deviceId);
    await expect(resumeLogin(id, request, who.deviceId)).rejects.toThrow();
    const configure = { ...request, mode: "configure" as const };
    await prepareLogin(who, configure);
    await expect(resumeLogin(id, configure, who.deviceId)).rejects.toThrow();
    await resumeLogin(id, configure, who.deviceId, who.permissions);
    const device = await issueDeviceCode("remote", "https://admin.invalid");
    const poll = {
      client_id,
      grant_type: "urn:ietf:params:oauth:grant-type:device_code",
      device_code: device.device_code,
    } as const;
    await expect(exchangeToken(poll)).rejects.toMatchObject({
      code: "authorization_pending",
    });
    await expect(exchangeToken(poll)).rejects.toMatchObject({
      code: "slow_down",
    });
    expect(await reviewDevice(id, device.user_code)).toEqual({
      name: "remote",
    });
    await reviewDevice(id, device.user_code, true, true);
    await expect(
      reviewDevice(id, device.user_code, true, true),
    ).rejects.toThrow();
    const other = await exchangeToken(poll);
    expect(other.private_read).toBe(true);
    await expect(exchangeToken(poll)).rejects.toThrow();
    const email = "demo@example.com";
    await prisma.codmEmail.create({
      data: { prefix: "demo", postfix: "@example.com" },
    });
    const p = await openCreate(who, {
      title: "测试",
      email,
      images: ["https://example.invalid/a.jpg"],
      description: "<img onerror=x>",
      price: 100,
    });
    expect(p).not.toHaveProperty("costPrice");
    expect(p).not.toHaveProperty("email");
    expect(p.status).toBe(2);
    const account = () =>
      prisma.codmAccount.findUniqueOrThrow({ where: { id: p.id } });
    expect((await account()).describe).toBe("&lt;img onerror=x&gt;");
    const change = {
      id: p.id,
      version: p.version,
      action: "edit" as const,
      patch: { price: 125 },
    };
    const pending = (await submitChanges(who, [change])).approval!;
    expect(Number((await account()).price)).toBe(100);
    await expect(decideChanges(id + 1, pending.id, true)).rejects.toThrow();
    await decideChanges(id, pending.id, true);
    expect(Number((await account()).price)).toBe(125);
    await expect(decideChanges(id, pending.id, true)).rejects.toThrow();
    expect((await approvalStatus(who, pending.id)).state).toBe("applied");
    const v = (await account()).updatedAt.toISOString();
    const second = await prisma.codmAccount.create({
      data: { serialNumber: "second", title: "second", status: 2 },
    });
    const batch = (
      await submitChanges(
        who,
        [
          { ...change, version: v, patch: { price: 200 } },
          {
            id: Number(second.id),
            version: second.updatedAt.toISOString(),
            action: "delete",
          },
        ],
        true,
      )
    ).approval!;
    await prisma.codmAccount.update({
      where: { id: second.id },
      data: { title: "changed", updatedAt: new Date(Date.now() + 1000) },
    });
    await expect(decideChanges(id, batch.id, true)).rejects.toThrow();
    expect(Number((await account()).price)).toBe(125);
    await decideChanges(id, batch.id, false);
    const edit = await submitChanges(who, [
      { ...change, version: v, patch: { title: "updated" } },
    ]);
    expect(edit.product?.title).toBe("updated");
    const deletion = (
      await submitChanges(who, [
        { id: p.id, version: edit.product!.version, action: "delete" },
      ])
    ).approval!;
    expect((await account()).deletedAt).toBeNull();
    await expect(
      editPermissions(id + 1, who.deviceId, ["products"]),
    ).rejects.toThrow();
    await editPermissions(id, who.deviceId, ["products"]);
    const restricted = await bearer("Bearer " + next.access_token);
    expect(restricted.permissions).toEqual(["products"]);
    await expect(submitChanges(restricted, [change])).rejects.toMatchObject({
      status: 403,
    });
    await expect(decideChanges(id, deletion.id, true)).rejects.toThrow();
    await revokeDevice(id, who.deviceId);
    await expect(decideChanges(id, deletion.id, true)).rejects.toThrow();
    await expect(bearer("Bearer " + next.access_token)).rejects.toThrow();
    await expect(
      exchangeToken({ ...refresh, refresh_token: next.refresh_token }),
    ).rejects.toThrow();
    await expect(manageMember(id, { id })).rejects.toThrow();
    const history = JSON.stringify((await platformOverview(id)).logs);
    for (const raw of [
      email,
      code_verifier,
      next.access_token,
      next.refresh_token,
      device.user_code,
      device.device_code,
    ])
      expect(history).not.toContain(raw);
  },
  30000,
);

it("敏感字段按单项权限返回", () => {
  const product = {
    email: "private@example.com",
    costPrice: 100,
    description: "demo",
  } as Parameters<typeof openProduct>[0];
  expect(openProduct(product, ["cost"])).not.toHaveProperty("email");
  expect(openProduct(product, ["cost"]).costPrice).toBe(100);
  expect(openProduct(product, ["email"])).not.toHaveProperty("costPrice");
  expect(openProduct(product, ["email"]).email).toBe(product.email);
});
it("批量权限不能替代单项权限，混合修改逐字段验证", () => {
  const who = {
    actor: 1,
    deviceId: "demo",
    privateRead: false,
    permissions: ["edit", "batch"] as Parameters<
      typeof checkChanges
    >[0]["permissions"],
  };
  const change = {
    id: 1,
    version: new Date().toISOString(),
    action: "edit" as const,
    patch: { title: "abc", price: 5 },
  };
  expect(() => checkChanges(who, [change], true)).toThrow("price");
  expect(() =>
    checkChanges(who, [{ ...change, patch: { status: 1 } }], false),
  ).toThrow("publish");
  expect(() =>
    checkChanges(
      who,
      [{ id: 1, version: change.version, action: "delete" }],
      true,
    ),
  ).toThrow("delete");
  expect(() =>
    checkChanges({ ...who, permissions: ["price", "edit"] }, [change], true),
  ).toThrow("batch");
});
