import { it, expect, vi, afterEach } from "vitest";
import { mkdtemp, writeFile, rm, readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient } from "@wuliuqi/api-client";
import { browserLogin, credentials, deviceLogin, originOf } from "./auth";
import { execute } from "./commands";
import { uploadImage, signUpload } from "./image";
function requestBody(body: RequestInit["body"]) {
  if (typeof body !== "string") throw new Error("Expected a JSON request body");
  return JSON.parse(body);
}
const origin = "https://admin.invalid";
const tokens = {
  access_token: "access",
  refresh_token: "refresh",
  expires_in: 900,
  private_read: false,
};
const dirs: string[] = [];
async function temporary() {
  const dir = await mkdtemp(join(tmpdir(), "wlq-cli-test-"));
  dirs.push(dir);
  return dir;
}
async function session(expires = Date.now() + 600000) {
  const dir = await temporary();
  const file = join(dir, "session.json");
  await writeFile(
    file,
    JSON.stringify({
      origin,
      access: "old",
      refresh: "first",
      loginId: "test",
      expires,
    }),
  );
  return { dir, file, store: credentials(dir) };
}
afterEach(async () => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  for (const dir of dirs.splice(0))
    await rm(dir, { recursive: true, force: true });
});
it("浏览器回调拒绝错误 state，授权码与 PKCE 绑定", async () => {
  const local = fetch;
  let challenge = "";
  const send = vi.fn<typeof fetch>(async (url, init) => {
    expect(url).toBe(origin + "/api/v1/oauth/token");
    const body = requestBody(init?.body);
    expect(
      createHash("sha256").update(body.code_verifier).digest("base64url"),
    ).toBe(challenge);
    expect(body.code).toBe("right");
    return Response.json(tokens);
  });
  vi.stubGlobal("fetch", send);
  let callback: Promise<void> | undefined;
  const login = browserLogin(origin, "test", (url) => {
    const q = new URL(url).searchParams;
    challenge = q.get("code_challenge")!;
    const uri = q.get("redirect_uri");
    callback = (async () => {
      expect((await local(uri + "?state=bad&code=bad")).status).toBe(400);
      expect(
        (await local(uri + "?state=" + q.get("state") + "&code=right")).status,
      ).toBe(200);
    })();
  });
  expect(await login).toEqual(tokens);
  await callback;
  expect(send).toHaveBeenCalledTimes(1);
});
it("拒绝远程明文或带凭据的后台地址", () => {
  for (const url of [
    "http://example.com",
    "https://a:b@example.com",
    "https://admin.invalid/path",
  ])
    expect(() => originOf(url)).toThrow();
  expect(originOf("http://127.0.0.1:3001/")).toBe("http://127.0.0.1:3001");
});
it("设备码等待和减速，仅向终端展示用户码", async () => {
  vi.useFakeTimers();
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const send = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(
      Response.json({
        device_code: "sensitive",
        user_code: "ABCD",
        verification_uri: origin + "/platform",
        expires_in: 600,
        interval: 5,
      }),
    )
    .mockResolvedValueOnce(
      Response.json({ error: "authorization_pending" }, { status: 400 }),
    )
    .mockResolvedValueOnce(
      Response.json({ error: "slow_down" }, { status: 400 }),
    )
    .mockResolvedValueOnce(Response.json(tokens));
  vi.stubGlobal("fetch", send);
  const p = deviceLogin(origin, "device");
  await vi.advanceTimersByTimeAsync(19999);
  expect(send).toHaveBeenCalledTimes(3);
  await vi.advanceTimersByTimeAsync(1);
  expect(await p).toEqual(tokens);
  expect(log.mock.calls.flat().join()).not.toContain("sensitive");
});
it("两个并发读取只轮换一次，退出撤销并清理本地凭据", async () => {
  const { store, file } = await session(0);
  const send = vi.fn<typeof fetch>(async (url, init) => {
    if (typeof url === "string" && url.endsWith("/token"))
      return Response.json(tokens);
    expect(new Headers(init?.headers).get("Authorization")).toBe(
      "Bearer access",
    );
    return Response.json({ actor: 1 });
  });
  vi.stubGlobal("fetch", send);
  await Promise.all([
    execute(["auth", "status"], store),
    execute(["auth", "status"], store),
  ]);
  expect(
    send.mock.calls.filter(
      ([u]) => typeof u === "string" && u.endsWith("/token"),
    ),
  ).toHaveLength(1);
  await execute(["auth", "logout"], store);
  await expect(readFile(file)).rejects.toMatchObject({ code: "ENOENT" });
});
it("批量预览只查详情，提交返回确认请求，单件上下架传入版本", async () => {
  const { store, dir } = await session();
  const send = vi.fn<typeof fetch>(async (url, init) =>
    Response.json(
      init?.method === "GET"
        ? { title: "test", version: "v1", email: "hidden", price: 100 }
        : { approval: { state: "pending" } },
    ),
  );
  vi.stubGlobal("fetch", send);
  const file = join(dir, "changes.json");
  await writeFile(
    file,
    JSON.stringify({
      changes: [
        { action: "edit", id: 1, version: "v1", patch: { price: 200 } },
      ],
    }),
  );
  const args = ["product", "batch", "--file", file];
  const result = await execute(args, store);
  expect(result).toMatchObject({
    submitted: false,
    preview: [{ stale: false, before: { price: 100 } }],
  });
  expect(JSON.stringify(result)).not.toContain("hidden");
  expect(send.mock.calls.map(([, i]) => i?.method)).toEqual(["GET"]);
  expect(await execute([...args, "--submit"], store)).toMatchObject({
    approval: { state: "pending" },
  });
  expect(send.mock.calls[1]?.[0]).toBe(origin + "/api/v1/products/batch");
  await execute(["product", "publish", "1", "--version", "v1"], store);
  expect(requestBody(send.mock.calls[2]?.[1]?.body)).toEqual({
    version: "v1",
    patch: { status: 1 },
  });
  await expect(
    execute(["product", "delete", "1"], store),
  ).rejects.toMatchObject({ code: "USAGE" });
  await expect(
    execute(["product", "publish", "1", "--version", "v1", "--dry-run"], store),
  ).rejects.toMatchObject({ code: "USAGE" });
});
it("先验证文件，再签名单对象 PUT，隔离两端凭据", async () => {
  const dir = await temporary(),
    file = join(dir, "test.png");
  const ticket = {
    bucket: "test-123",
    region: "ap-test",
    key: "accounts/1800000000000_abcd1234.png",
    url: "https://cdn.invalid/a.png",
    contentType: "image/png",
    size: 8,
    startTime: 100,
    expiredTime: 200,
    credentials: {
      tmpSecretId: "demo",
      tmpSecretKey: "test",
      sessionToken: "temp",
    },
  };
  const sdk = createClient(origin, "access", async () => Response.json(ticket));
  const put = vi.fn<typeof fetch>(
    async () => new Response(null, { status: 200 }),
  );
  await writeFile(file, "invalid");
  await expect(uploadImage(sdk, file, put)).rejects.toMatchObject({
    code: "INVALID_IMAGE",
  });
  await writeFile(file, Buffer.from("89504e470d0a1a0a", "hex"));
  const result = await uploadImage(sdk, file, put);
  expect(result).toEqual({
    url: ticket.url,
    contentType: "image/png",
    size: 8,
  });
  expect(signUpload(ticket, "test-123.cos.ap-test.myqcloud.com")).toContain(
    "q-signature=c9d45f55e3630c16367010ebe5b183a176177e8b",
  );
  expect(put.mock.calls[0]?.[0]).toBe(
    "https://test-123.cos.ap-test.myqcloud.com/accounts/1800000000000_abcd1234.png",
  );
  expect(JSON.stringify(put.mock.calls)).not.toContain("Bearer");
});

it("短命令默认使用正式后台，支持单独配置和敏感读取", async () => {
  const store = credentials(await temporary());
  const login = vi
    .spyOn(store, "login")
    .mockResolvedValue({ origin, loggedIn: true, privateRead: false });
  for (const mode of [undefined, "configure", "private"]) {
    await execute(["login", ...(mode ? ["--" + mode] : [])], store);
    expect(login).toHaveBeenLastCalledWith(
      "https://wuliuqi-admin.vercel.app",
      false,
      false,
      undefined,
      mode,
    );
  }
  await expect(
    execute(["login", "--private", "--device"], store),
  ).rejects.toThrow();
  await execute(["auth", "login", "--server", origin], store);
  expect(login).toHaveBeenLastCalledWith(
    origin,
    false,
    false,
    undefined,
    undefined,
  );
});
it("已有设备仅复用匹配会话，回调不重新兑换令牌", async () => {
  const prepare = vi.fn(async () => {});
  const resume = vi.fn(async () => ({ private_read: false }));
  let callback: Promise<Response> | undefined;
  const login = browserLogin(
    origin,
    "test",
    (url) => {
      const u = new URL(url);
      expect(u.pathname).toBe("/cli/authorize");
      expect(u.searchParams.get("mode")).toBe("configure");
      callback = fetch(
        u.searchParams.get("redirect_uri") +
          "?state=" +
          u.searchParams.get("state") +
          "&resumed=abc",
      );
    },
    3000,
    { prepare, resume, mode: "configure" },
  );
  await login;
  expect(prepare).toHaveBeenCalledOnce();
  expect(resume).toHaveBeenCalledWith("abc");
  expect(await (await callback)?.text()).toContain("登录成功");
});

it("浏览器取消登录保留原会话", async () => {
  const { store, file } = await session();
  const before = await readFile(file, "utf8");
  const local = fetch;
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json({ prepared: true })),
  );
  let callback: Promise<Response> | undefined;
  vi.spyOn(console, "error").mockImplementation((line: string) => {
    const q = new URL(line.slice(line.indexOf("https:"))).searchParams;
    callback = local(
      q.get("redirect_uri") +
        "?state=" +
        q.get("state") +
        "&error=access_denied",
    );
  });
  await expect(store.login(origin, false, true)).rejects.toMatchObject({
    code: "ACCESS_DENIED",
  });
  expect(await (await callback)?.text()).toContain("已取消");
  expect(await readFile(file, "utf8")).toBe(before);
});

it("官方状态、成交筛选和旧参数均按原值传递", async () => {
  const { store } = await session();
  const send = vi.fn<typeof fetch>(async () => Response.json({ list: [] }));
  vi.stubGlobal("fetch", send);
  await execute(
    [
      "product",
      "list",
      "--product-status=22",
      "--publish-status=3",
      "--sold",
      "false",
    ],
    store,
  );
  const params = new URL(String(send.mock.calls[0]?.[0] as string))
    .searchParams;
  expect(Object.fromEntries(params)).toMatchObject({
    product_status: "22",
    publish_status: "3",
    sold: "false",
  });
  await execute(["product", "list", "--status", "1"], store);
  expect(
    new URL(String(send.mock.calls[1]?.[0] as string)).searchParams.get(
      "status",
    ),
  ).toBe("1");
});

it("模板、发布进度和恢复使用原请求号", async () => {
  const { store, dir } = await session();
  const send = vi.fn<typeof fetch>(async () => Response.json({}));
  vi.stubGlobal("fetch", send);
  const file = join(dir, "publication.json"),
    requestId = crypto.randomUUID();
  await writeFile(
    file,
    JSON.stringify({
      templateId: "legacy/101",
      shopId: "101",
      attributes: { level: 0 },
    }),
  );
  await execute(["shop", "templates", "--shop", "101"], store);
  await execute(
    ["product", "create", "--file", file, "--request-id", requestId],
    store,
  );
  await execute(["product", "progress", "--request-id", requestId], store);
  await writeFile(file, "{}");
  await execute(["product", "resume", requestId, "--file", file], store);
  expect(send.mock.calls[0]?.[0]).toBe(origin + "/api/v1/templates?shopId=101");
  expect(requestBody(send.mock.calls[1]?.[1]?.body)).toMatchObject({
    templateId: "legacy/101",
    requestId,
    attributes: { level: 0 },
  });
  expect(send.mock.calls[2]?.[0]).toBe(
    origin + "/api/v1/publications?requestId=" + requestId,
  );
  expect(send.mock.calls[3]?.[0]).toBe(
    origin + "/api/v1/publications/" + requestId + "/resume",
  );
});
