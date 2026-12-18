import { randomBytes, createHash } from "node:crypto";
import { prisma } from "@wuliuqi/db";
import type { Prisma } from "@prisma/client";
import {
  defaultPermissions,
  permissionList,
  type Permission,
  authorizeInput,
  tokenInput,
  type Authorization,
  type TokenRequest,
} from "@wuliuqi/validators";
import { DomainError } from "./admin";

const secret = () => randomBytes(32).toString("base64url");
const hash = (raw: string) =>
  createHash("sha256").update(raw).digest("base64url");
const later = (seconds: number) => new Date(Date.now() + seconds * 1000);
const devices = prisma.apiDevice;
export type Caller = {
  actor: number;
  deviceId: string;
  privateRead: boolean;
  permissions: Permission[];
};
export function requirePermission(who: Caller, permission: Permission) {
  if (!who.permissions.includes(permission))
    throw new DomainError(
      "FORBIDDEN",
      "设备未获授权：" + permission + "，请运行 wlq login --configure",
      403,
    );
}
function grantFields(input: Permission[] | boolean) {
  const permissions = permissionList.parse(
    typeof input === "boolean"
      ? [...defaultPermissions, ...(input ? ["email", "cost"] : [])]
      : input,
  );
  return {
    permissions,
    privateRead: permissions.includes("email") && permissions.includes("cost"),
  };
}
export async function editPermissions(
  actor: number,
  id: string,
  permissions: Permission[],
) {
  await prisma.$transaction(async (tx) => {
    const result = await tx.apiDevice.updateMany({
      where: {
        id,
        userId: actor,
        revokedAt: null,
        expiresAt: { gt: new Date() },
        accessHash: { not: null },
      },
      data: { ...grantFields(permissions), loginHash: null, loginUntil: null },
    });
    if (!result.count) invalid();
    await tx.apiApproval.updateMany({
      where: { deviceId: id, state: "pending" },
      data: { state: "revoked" },
    });
    await audit({ actor, deviceId: id }, "编辑权限", "成功", tx, undefined, {
      permissions,
    });
  });
}

// Only a bearer-authenticated CLI can register a pending browser return.
// Hash the entire validated request, including state, mode and loopback port.
function binding(request: Authorization) {
  return hash(JSON.stringify(authorizeInput.parse(request)));
}
export async function prepareLogin(who: Caller, request: Authorization) {
  const result = await devices.updateMany({
    where: {
      id: who.deviceId,
      userId: who.actor,
      kind: "browser",
      name: request.device_name,
      revokedAt: null,
      expiresAt: { gt: new Date() },
      accessHash: { not: null },
    },
    data: { loginHash: binding(request), loginUntil: later(300) },
  });
  return { prepared: !!result.count };
}
export async function pendingLogin(actor: number, request: Authorization) {
  return devices.findFirst({
    where: {
      userId: actor,
      kind: "browser",
      loginHash: binding(request),
      loginUntil: { gt: new Date() },
      accessHash: { not: null },
      revokedAt: null,
      expiresAt: { gt: new Date() },
    },
    select: { id: true, permissions: true },
  });
}
export async function resumeLogin(
  actor: number,
  request: Authorization,
  id: string,
  permissions?: Permission[],
) {
  if (Boolean(request.mode) !== Boolean(permissions)) invalid();
  await prisma.$transaction(async (tx) => {
    const result = await tx.apiDevice.updateMany({
      where: {
        id,
        userId: actor,
        kind: "browser",
        loginHash: binding(request),
        loginUntil: { gt: new Date() },
        accessHash: { not: null },
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      data: {
        loginHash: null,
        loginUntil: null,
        ...(permissions ? grantFields(permissions) : {}),
      },
    });
    if (!result.count) invalid();
    if (permissions)
      await tx.apiApproval.updateMany({
        where: { deviceId: id, state: "pending" },
        data: { state: "revoked" },
      });
    await audit(
      { actor, deviceId: id },
      permissions ? "重新配置权限" : "复用登录",
      "成功",
      tx,
      undefined,
      permissions ? { permissions } : undefined,
    );
  });
  const url = new URL(request.redirect_uri);
  url.searchParams.set("state", request.state);
  url.searchParams.set("resumed", id);
  return url.href;
}
type AuditClient = Pick<Prisma.TransactionClient, "apiAudit">;
export async function audit(
  who: { actor: number; deviceId?: string },
  action: string,
  result: string,
  tx: AuditClient = prisma,
  productId?: number,
  detail?: Prisma.InputJsonValue,
) {
  await tx.apiAudit.create({
    data: {
      actor: who.actor,
      deviceId: who.deviceId,
      action,
      result,
      productId,
      detail,
    },
  });
}
function invalid(code = "invalid_grant"): never {
  throw new DomainError(code, "授权无效、已使用或已过期", 400);
}
export async function authorizeBrowser(
  actor: number,
  raw: Authorization,
  allow: boolean,
  selection: Permission[] | boolean,
) {
  const request = authorizeInput.parse(raw);
  const url = new URL(request.redirect_uri);
  url.searchParams.set("state", request.state);
  if (!allow) {
    url.searchParams.set("error", "access_denied");
    await audit({ actor }, "授权码", "拒绝");
  } else {
    const code = secret();
    await prisma.$transaction(async (tx) => {
      const d = await tx.apiDevice.create({
        data: {
          userId: actor,
          kind: "browser",
          name: request.device_name,
          codeHash: hash(code),
          challenge: request.code_challenge,
          redirect: request.redirect_uri,
          ...grantFields(selection),
          expiresAt: later(120),
        },
      });
      await audit({ actor, deviceId: d.id }, "授权码", "允许", tx);
    });
    url.searchParams.set("code", code);
  }
  return url.toString();
}
export async function issueDeviceCode(name: string, origin: string) {
  const device_code = secret(),
    user_code = randomBytes(6)
      .toString("hex")
      .toUpperCase()
      .match(/.{4}/g)!
      .join("-");
  await devices.deleteMany({
    where: { accessHash: null, expiresAt: { lt: new Date() } },
  });
  if (
    (await devices.count({
      where: { userId: null, expiresAt: { gt: new Date() } },
    })) >= 1000
  )
    throw new DomainError("temporarily_unavailable", "待授权设备过多", 429);
  await devices.create({
    data: {
      kind: "device",
      name,
      codeHash: hash(device_code),
      userCodeHash: hash(user_code),
      expiresAt: later(600),
    },
  });
  return {
    device_code,
    user_code,
    verification_uri: new URL("/platform?device=1", origin).href,
    expires_in: 600,
    interval: 5,
  };
}
export async function reviewDevice(
  actor: number,
  code: string,
  allow?: boolean,
  selection: Permission[] | boolean = false,
) {
  const userCodeHash = hash(code.trim().toUpperCase());
  const where = {
    userCodeHash,
    userId: null,
    revokedAt: null,
    expiresAt: { gt: new Date() },
  };
  const d = await devices.findFirst({ where });
  if (!d) invalid();
  if (allow !== undefined)
    await prisma.$transaction(async (tx) => {
      const update = await tx.apiDevice.updateMany({
        where,
        data: {
          userId: actor,
          userCodeHash: null,
          ...grantFields(selection),
          revokedAt: allow ? null : new Date(),
        },
      });
      if (!update.count) invalid();
      await audit(
        { actor, deviceId: d.id },
        "设备码",
        allow ? "允许" : "拒绝",
        tx,
      );
    });
  return { name: d.name };
}
export async function exchangeToken(raw: TokenRequest) {
  const input = tokenInput.parse(raw);
  const refreshing = input.grant_type === "refresh_token";
  const where = refreshing
    ? { refreshHash: hash(input.refresh_token) }
    : {
        codeHash: hash(
          input.grant_type === "authorization_code"
            ? input.code
            : input.device_code,
        ),
      };
  const d = await devices.findFirst({ where });
  if (!d) invalid();
  if (d.expiresAt <= new Date())
    invalid(
      d.kind === "device" && !refreshing ? "expired_token" : "invalid_grant",
    );
  if (input.grant_type === "authorization_code") {
    if (
      d.kind !== "browser" ||
      d.redirect !== input.redirect_uri ||
      d.challenge !== hash(input.code_verifier)
    )
      invalid();
  } else if (!refreshing) {
    if (d.kind !== "device") invalid();
    if (d.revokedAt) invalid("access_denied");
    if (!d.userId) {
      const r = await devices.updateMany({
        where: {
          id: d.id,
          userId: null,
          OR: [{ nextPoll: null }, { nextPoll: { lte: new Date() } }],
        },
        data: { nextPoll: later(5) },
      });
      invalid(r.count ? "authorization_pending" : "slow_down");
    }
  }
  if (!d.userId || d.revokedAt) invalid();
  const actor = d.userId;
  const access_token = secret(),
    refresh_token = secret();
  await prisma.$transaction(async (tx) => {
    const r = await tx.apiDevice.updateMany({
      where: {
        id: d.id,
        ...where,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      data: {
        accessHash: hash(access_token),
        refreshHash: hash(refresh_token),
        codeHash: null,
        challenge: null,
        redirect: null,
        accessUntil: later(900),
        expiresAt: refreshing ? d.expiresAt : later(30 * 86400),
      },
    });
    if (!r.count) invalid();
    await audit(
      { actor, deviceId: d.id },
      refreshing ? "令牌轮换" : "登录",
      "成功",
      tx,
    );
  });
  return {
    access_token,
    refresh_token,
    token_type: "Bearer" as const,
    expires_in: 900,
    private_read: d.privateRead,
  };
}
export async function bearer(header: string | null): Promise<Caller> {
  const token = header?.match(/^Bearer ([A-Za-z0-9_-]{43})$/i)?.[1];
  const d =
    token &&
    (await devices.findFirst({
      where: {
        accessHash: hash(token),
        accessUntil: { gt: new Date() },
        expiresAt: { gt: new Date() },
        revokedAt: null,
      },
    }));
  if (!d || !d.userId)
    throw new DomainError("invalid_token", "请刷新令牌或重新登录", 401);
  return {
    actor: d.userId,
    deviceId: d.id,
    privateRead: d.privateRead,
    permissions: permissionList.parse(d.permissions),
  };
}
export async function revokeDevice(actor: number, deviceId: string) {
  await prisma.$transaction(async (tx) => {
    const changed = await tx.apiDevice.updateMany({
      where: { id: deviceId, userId: actor, revokedAt: null },
      data: {
        revokedAt: new Date(),
        accessHash: null,
        refreshHash: null,
        codeHash: null,
      },
    });
    if (!changed.count) invalid();
    await tx.apiApproval.updateMany({
      where: { deviceId, state: "pending" },
      data: { state: "revoked" },
    });
    await audit({ actor, deviceId }, "撤销设备", "成功", tx);
  });
}
export async function platformOverview(actor: number) {
  const [members, authorized, approvals, logs] = await Promise.all([
    prisma.user.findMany({
      select: { id: true, email: true, name: true },
      orderBy: { id: "asc" },
    }),
    devices.findMany({
      where: {
        userId: actor,
        revokedAt: null,
        accessHash: { not: null },
        expiresAt: { gt: new Date() },
      },
      select: {
        id: true,
        name: true,
        kind: true,
        permissions: true,
        privateRead: true,
        expiresAt: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.apiApproval.findMany({
      where: {
        device: {
          userId: actor,
          revokedAt: null,
          expiresAt: { gt: new Date() },
        },
        state: "pending",
        expiresAt: { gt: new Date() },
      },
      include: { device: { select: { name: true } } },
      orderBy: { createdAt: "asc" },
      take: 50,
    }),
    prisma.apiAudit.findMany({ orderBy: { createdAt: "desc" }, take: 100 }),
  ]);
  return {
    actor,
    members,
    authorized: authorized.map((d) => ({
      ...d,
      permissions: permissionList.parse(d.permissions),
    })),
    approvals,
    logs,
  };
}
export async function manageMember(
  actor: number,
  input: { name: string; email: string; password: string } | { id: number },
) {
  await prisma.$transaction(
    async (tx) => {
      if ("id" in input) {
        if (input.id === actor) throw new DomainError("SELF", "不能移除自己");
        await tx.user.delete({ where: { id: input.id } });
        await audit({ actor }, "移除成员 " + input.id, "成功", tx);
      } else {
        const member = await tx.user.create({ data: input });
        await audit({ actor }, "新增成员 " + member.id, "成功", tx);
      }
    },
    { isolationLevel: "Serializable" },
  );
}
