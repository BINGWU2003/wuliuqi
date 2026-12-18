import { ApiError, createClient, type Tokens } from "@wuliuqi/api-client";
import { createHash, randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { homedir, hostname } from "node:os";
import { mkdir, open, readFile, rename, unlink, stat } from "node:fs/promises";
import { join } from "node:path";
const delay = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

export class CliError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly exit = 2,
  ) {
    super(message);
  }
}
const client_id = "wuliuqi-cli";
const random = () => randomBytes(32).toString("base64url");
export function originOf(raw: string) {
  try {
    const u = new URL(raw);
    if (u.pathname !== "/" || u.hash || u.search) throw Error();
    createClient(raw);
    return u.origin;
  } catch {
    throw new CliError(
      "INVALID_ORIGIN",
      "请提供 HTTPS 后台根地址，本机可使用 HTTP",
    );
  }
}
function launch(url: string) {
  const [cmd, ...args] =
    process.platform === "win32"
      ? ["rundll32.exe", "url.dll,FileProtocolHandler", url]
      : [process.platform === "darwin" ? "open" : "xdg-open", url];
  const child = spawn(cmd!, args, { stdio: "ignore", windowsHide: true });
  child.on("error", () =>
    console.error("无法启动浏览器，请手动打开上面的地址"),
  );
  child.unref();
}
export async function browserLogin(
  origin: string,
  device_name: string,
  show: (url: string) => void,
  timeout = 300000,
  options: {
    mode?: "configure" | "private";
    prepare?: (
      request: Parameters<ReturnType<typeof createClient>["prepare"]>[0],
    ) => Promise<void>;
    resume?: (id: string) => Promise<Pick<Tokens, "private_read">>;
    save?: (tokens: Tokens) => Promise<void>;
  } = {},
) {
  const sdk = createClient(origin);
  const state = random(),
    code_verifier = random();
  const code_challenge = createHash("sha256")
    .update(code_verifier)
    .digest("base64url");
  const server = createServer();
  let timer: NodeJS.Timeout | undefined;
  let reply: import("node:http").ServerResponse | undefined;
  try {
    const grant = await new Promise<{
      code: string;
      redirect_uri: string;
      resumed: string | null;
    }>((resolve, reject) => {
      timer = setTimeout(
        () => reject(new CliError("TIMEOUT", "登录超时，请重新登录", 3)),
        timeout,
      );
      server.once("error", reject);
      server.listen(0, "127.0.0.1", () => {
        const addr = server.address();
        if (!addr || typeof addr === "string") return reject(Error());
        const host = "127.0.0.1:" + addr.port;
        const redirect_uri = "http://" + host + "/callback";
        server.on("request", (req, res) => {
          res.setHeader("Content-Type", "text/plain; charset=utf-8");
          res.setHeader("Cache-Control", "no-store");
          res.setHeader("Referrer-Policy", "no-referrer");
          const u = URL.parse(req.url ?? "", redirect_uri);
          if (
            req.method !== "GET" ||
            req.headers.host !== host ||
            u?.pathname !== "/callback" ||
            u.searchParams.get("state") !== state
          ) {
            res.writeHead(400).end("无效的登录回调");
            return;
          }
          const code = u.searchParams.get("code");
          if (reply) {
            res.writeHead(409).end("登录处理中");
            return;
          }
          const resumed = u.searchParams.get("resumed");
          if (
            (!code && !(resumed && options.resume)) ||
            u.searchParams.has("error")
          ) {
            res.end("已取消登录");
            reject(new CliError("ACCESS_DENIED", "已拒绝登录", 3));
            return;
          }
          reply = res;
          resolve({ code: code ?? "", redirect_uri, resumed });
        });
        const request = {
          client_id: "wuliuqi-cli",
          response_type: "code",
          code_challenge_method: "S256",
          redirect_uri,
          device_name,
          state,
          code_challenge,
          ...(options.mode ? { mode: options.mode } : {}),
        } as const;
        const openPage = () => {
          if (server.listening) show(sdk.authorizeUrl(request));
        };
        if (options.prepare)
          void options.prepare(request).then(openPage, reject);
        else openPage();
      });
    });
    if (grant.resumed && options.resume) {
      const result = await options.resume(grant.resumed);
      reply?.end("登录成功，可以关闭此页面并返回终端。");
      return result;
    }
    const tokens = await sdk.exchange({
      client_id,
      grant_type: "authorization_code",
      code_verifier,
      code: grant.code,
      redirect_uri: grant.redirect_uri,
    });
    await options.save?.(tokens);
    reply?.end("登录成功，可以关闭此页面并返回终端。");
    return tokens;
  } catch (e) {
    reply?.end("登录失败，请返回终端查看详情。");
    throw e;
  } finally {
    clearTimeout(timer);
    server.close();
    server.closeIdleConnections();
  }
}

export async function deviceLogin(origin: string, name: string) {
  const sdk = createClient(origin);
  const d = await sdk.device(name);
  if (new URL(d.verification_uri).origin !== origin)
    throw new CliError("INVALID_ORIGIN", "设备验证地址与后台不一致");
  console.error(
    "请本人打开 " + d.verification_uri + " 并输入设备码 " + d.user_code,
  );
  const end = Date.now() + d.expires_in * 1000;
  let wait = Math.max(5, d.interval);
  while (Date.now() + wait * 1000 < end) {
    await delay(wait * 1000);
    try {
      return await sdk.exchange({
        client_id,
        grant_type: "urn:ietf:params:oauth:grant-type:device_code",
        device_code: d.device_code,
      });
    } catch (e) {
      if (!(e instanceof ApiError)) throw e;
      if (e.code === "slow_down") wait += 5;
      else if (e.code !== "authorization_pending") throw e;
    }
  }
  throw new CliError("TIMEOUT", "设备码过期", 3);
}
type Session = {
  loginId: string;
  origin: string;
  access: string;
  refresh: string;
  expires: number;
};
export function credentials(dir = join(homedir(), ".wuliuqi")) {
  const file = join(dir, "session.json");
  async function read(): Promise<Session> {
    try {
      const s = JSON.parse(await readFile(file, "utf8"));
      if (
        !s.access ||
        !s.refresh ||
        !Number.isFinite(s.expires) ||
        originOf(s.origin) !== s.origin
      )
        throw Error();
      return s;
    } catch {
      throw new CliError("LOGIN_REQUIRED", "请先执行 wlq login", 3);
    }
  }
  async function save(origin: string, tokens: Tokens, loginId = random()) {
    const s = {
      origin,
      loginId,
      access: tokens.access_token,
      refresh: tokens.refresh_token,
      expires: Date.now() + tokens.expires_in * 1000,
    };
    const temp = file + "." + random();
    try {
      const out = await open(temp, "wx", 0o600);
      try {
        await out.writeFile(JSON.stringify(s));
      } finally {
        await out.close();
      }
      await rename(temp, file);
    } catch (e) {
      await unlink(temp).catch(() => undefined);
      throw e;
    }
    return s;
  }
  async function locked<T>(fn: () => Promise<T>) {
    await mkdir(dir, { recursive: true, mode: 0o700 });
    const lock = file + ".lock";
    for (let n = 0; n < 100; n++) {
      const handle = await open(lock, "wx", 0o600).catch(async (e) => {
        if (e.code !== "EEXIST") throw e;
        const previous = await stat(lock).catch(() => null);
        if (previous && Date.now() - previous.mtimeMs > 180000)
          await unlink(lock).catch(() => undefined);
        return null;
      });
      if (handle) {
        try {
          return await fn();
        } finally {
          await handle.close();
          await unlink(lock);
        }
      }
      await delay(100);
    }
    throw new CliError("AUTH_BUSY", "另一进程正在更新授权，请稍后重试", 3);
  }
  return {
    async login(
      origin: string,
      device: boolean,
      noBrowser: boolean,
      name = hostname(),
      mode?: "configure" | "private",
    ) {
      const prior = await read().catch(() => null);
      const saveLogin = async (tokens: Tokens) => {
        await locked(() => save(origin, tokens));
      };
      if (device) {
        const tokens = await deviceLogin(origin, name);
        await saveLogin(tokens);
        return { origin, privateRead: tokens.private_read, loggedIn: true };
      }
      const t = await browserLogin(
        origin,
        name,
        (url) => {
          console.error("请在本机浏览器确认 " + url);
          if (!noBrowser) launch(url);
        },
        300000,
        {
          mode,
          save: saveLogin,
          ...(prior?.origin === origin
            ? {
                prepare: async (request) => {
                  try {
                    await this.run(async (sdk, current) => {
                      if (current === origin) await sdk.prepare(request);
                    });
                  } catch (e) {
                    if (!(
                      e instanceof ApiError &&
                      [400, 401, 404].includes(e.status)
                    ))
                      throw e;
                  }
                },
                resume: async (id) => {
                  const me = await this.run(async (sdk, current) => {
                    if (current !== origin)
                      throw new CliError(
                        "SESSION_CHANGED",
                        "登录会话已切换",
                        3,
                      );
                    return sdk.me();
                  });
                  if (me.deviceId !== id)
                    throw new CliError("SESSION_CHANGED", "登录会话已切换", 3);
                  return { private_read: me.privateRead };
                },
              }
            : {}),
        },
      );

      return { origin, privateRead: t.private_read, loggedIn: true };
    },
    async run<T>(
      operation: (
        sdk: ReturnType<typeof createClient>,
        origin: string,
      ) => Promise<T>,
      logout = false,
    ) {
      let session = await read();
      const refresh = () =>
        locked(async () => {
          const latest = await read();
          if (
            latest.origin !== session.origin ||
            latest.loginId !== session.loginId
          )
            throw new CliError(
              "SESSION_CHANGED",
              "登录会话已切换，请重新核对",
              3,
            );
          if (latest.access !== session.access) return latest;
          const tokens = await createClient(latest.origin).exchange({
            grant_type: "refresh_token",
            refresh_token: latest.refresh,
            client_id,
          });
          return save(latest.origin, tokens, latest.loginId);
        });
      if (session.expires <= Date.now() + 30000) session = await refresh();
      const call = () =>
        operation(createClient(session.origin, session.access), session.origin);
      let result: T;
      try {
        result = await call();
      } catch (e) {
        if (!(e instanceof ApiError) || e.status !== 401) throw e;
        session = await refresh();
        result = await call();
      }
      if (logout)
        await locked(async () => {
          if ((await read()).access === session.access) await unlink(file);
        });
      return result;
    },
  };
}
