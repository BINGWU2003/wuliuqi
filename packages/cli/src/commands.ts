import { parseArgs } from "node:util";
import { readFile } from "node:fs/promises";
import { text } from "node:stream/consumers";
import type { createClient } from "@wuliuqi/api-client";
import { credentials, originOf, CliError } from "./auth";
import { uploadImage } from "./image";
import { version as cliVersion } from "../package.json";

type Client = ReturnType<typeof createClient>;
const help = `五六七 CLI · wlq 或 wuliuqi
  login [--configure | --private] [--server <后台根地址>] [--name <设备名>] [--device | --no-browser]
  whoami | logout（兼容 auth login / status / logout）
  shop list
  product list [--tab all|listed|shop|pending_shop|offline|sold|ignored] [--shop <授权ID>] [--page 1] [--limit 10] [--keyword 词] [--product-status=22] [--publish-status=3] [--sold true|false] [--status 1|2|3 (旧)] [--sort latest|price_asc|price_desc]
  product get <ID>
  shop templates --shop <授权ID>
  product create --file <商品.json> [--request-id <UUID>]
  product progress [--request-id <UUID>]
  product resume <操作ID> --file <恢复.json>
  product edit <ID> --version <版本> --file <变更.json>
  product publish|unpublish|delete <ID> --version <版本>
  product batch --file <批量.json> [--submit]
  product approval <确认请求ID>
  image upload <本地图片>
  sync status | sync run [--full]

--file - 从标准输入读取 JSON。版本取自 product get 的 version。
edit 文件只包含变更字段，例如 {"price":120}。批量格式为 {"changes":[{"id":1,"action":"edit","version":"…","patch":{"price":120}}]}。
批量默认只读预览。改价、批量提交和删除返回网页确认链接。
所有命令支持 --json，登录提示写入标准错误。`;
const rules: Record<string, string> = {
  "auth login": "server name device no-browser configure private",
  "auth status": "",
  "auth logout": "",
  "shop list": "",
  "product list":
    "tab shop page limit keyword status sort product-status publish-status sold",
  "product get": "@",
  "shop templates": "shop",
  "product progress": "request-id",
  "product resume": "@ file",
  "product create": "file request-id",
  "product edit": "@ version file",
  "product publish": "@ version",
  "product unpublish": "@ version",
  "product delete": "@ version",
  "product batch": "file submit",
  "product approval": "@",
  "image upload": "@",
  "sync status": "",
  "sync run": "full",
};
function invalid(message: string): never {
  throw new CliError("USAGE", message);
}
function integer(v: string, max = Number.MAX_SAFE_INTEGER) {
  if (!/^[1-9]\d*$/.test(v) || Number(v) > max) invalid("无效的正整数参数");
  return Number(v);
}
async function input(file: string | undefined) {
  if (!file) invalid("请指定 --file 文件名或 -");
  try {
    const value = JSON.parse(
      (file === "-"
        ? await text(process.stdin)
        : await readFile(file, "utf8")
      ).replace(/^\uFEFF/, ""),
    );
    if (!value || typeof value !== "object" || Array.isArray(value))
      throw Error();
    return value;
  } catch {
    invalid("无法读取文件，请检查 UTF-8 JSON 对象");
  }
}
function parse(args: string[]) {
  try {
    const options = Object.fromEntries(
      [
        "server",
        "name",
        "file",
        "version",
        "tab",
        "shop",
        "request-id",
        "page",
        "limit",
        "keyword",
        "status",
        "product-status",
        "publish-status",
        "sold",
        "sort",
      ].map((k) => [k, { type: "string" as const }]),
    );
    const flag = { type: "boolean" as const };
    return parseArgs({
      args,
      options: {
        ...options,
        help: { ...flag, short: "h" },
        json: flag,
        device: flag,
        configure: flag,
        private: flag,
        "no-browser": flag,
        submit: flag,
        full: flag,
      },
      allowPositionals: true,
    });
  } catch {
    invalid("参数错误，请执行 wlq --help");
  }
}
export async function execute(args: string[], store = credentials()) {
  if (
    args.includes("--version") &&
    args.filter((a) => a !== "--json").length === 1
  )
    return { version: cliVersion };
  const { values: v, positionals: p } = parse(args);
  if (v.help || !args.length || p[0] === "help") return { help };
  if (p[0] === "login" || p[0] === "logout" || p[0] === "whoami")
    p.splice(0, 1, "auth", p[0] === "whoami" ? "status" : p[0]);
  const command = p.slice(0, 2).join(" ");
  const rule = rules[command]?.split(" ");
  if (
    !rule ||
    p.length !== (rule.includes("@") ? 3 : 2) ||
    Object.keys(v).some((k) => k !== "json" && !rule.includes(k))
  )
    invalid("命令或参数错误，请执行 wlq --help");
  const opt = v as Record<string, string | boolean | undefined>;
  const val = (key: string) => opt[key] as string | undefined;
  const arg = p[2]!;
  if (command === "auth login") {
    if (
      (v.device && (v["no-browser"] || v.private || v.configure)) ||
      (v.private && v.configure)
    )
      invalid("请选择一种登录方式");
    const url = originOf(val("server") ?? "https://wuliuqi-admin.vercel.app");
    return store.login(
      url,
      !!v.device,
      !!v["no-browser"],
      val("name"),
      v.private ? "private" : v.configure ? "configure" : undefined,
    );
  }
  const data = rule.includes("file") ? await input(val("file")) : undefined;
  if (command === "product create")
    data.requestId = val("request-id") ?? data.requestId ?? crypto.randomUUID();
  const id =
    rule.includes("@") &&
    command !== "image upload" &&
    command !== "product resume" &&
    command !== "product approval"
      ? integer(arg)
      : 0;
  const version = val("version") ?? "";
  if (rule.includes("version") && !version) invalid("请携带商品当前 --version");
  return store.run<unknown>(async (sdk, origin) => {
    switch (command) {
      case "auth status":
        return { origin, ...(await sdk.me()) };
      case "auth logout":
        return sdk.revoke();
      case "shop list":
        return sdk.shops();
      case "image upload":
        return uploadImage(sdk, arg);
      case "product get":
        return sdk.product(id);
      case "product list": {
        const q: Record<string, string | number> = {};
        for (const k of ["page", "limit", "status"])
          if (val(k) !== undefined)
            q[k] = integer(
              val(k)!,
              k === "limit" ? 100 : k === "status" ? 3 : 1e7,
            );
        for (const k of ["keyword", "sort", "tab"]) if (val(k)) q[k] = val(k)!;
        if (val("shop")) q.shop_id = val("shop")!;
        for (const k of ["product-status", "publish-status", "sold"]) {
          const v = val(k);
          if (v === undefined) continue;
          if (
            k === "sold" ? !["true", "false"].includes(v) : !/^-?\d+$/.test(v)
          )
            invalid("无效筛选参数 " + k);
          q[k.replace("-", "_")] = v;
        }
        return sdk.products(q);
      }
      case "shop templates":
        return sdk.templates(val("shop") || invalid("请指定 --shop"));
      case "product progress":
        return sdk.publications(val("request-id"));
      case "product resume":
        return sdk.resume(arg, data);
      case "product create":
        return sdk.create(data);
      case "product edit":
        return sdk.edit(id, { version, patch: data });
      case "product publish":
      case "product unpublish":
        return sdk.edit(id, {
          version,
          patch: { status: command === "product publish" ? 1 : 2 },
        });
      case "product delete":
        return sdk.remove(id, version);
      case "product approval":
        return sdk.approval(arg);
      case "product batch":
        return batch(sdk, data.changes, !!v.submit);
      case "sync status":
        return sdk.sync();
      case "sync run":
        return sdk.scan(v.full ? "full" : "incremental");
      default:
        return invalid("未知命令");
    }
  }, command === "auth logout");
}

async function batch(
  sdk: Client,
  changes: Parameters<Client["batch"]>[0],
  submit: boolean,
) {
  if (
    !Array.isArray(changes) ||
    !changes.length ||
    changes.length > 20 ||
    changes.some(
      (c) =>
        !c ||
        !Number.isSafeInteger(c.id) ||
        c.id <= 0 ||
        typeof c.version !== "string" ||
        !(
          c.action === "delete" ||
          (c.action === "edit" && c.patch && Object.keys(c.patch).length)
        ),
    ) ||
    new Set(changes.map((c) => c.id)).size !== changes.length
  )
    invalid("请提供 1 至 20 个不重复商品的 changes 数组");
  if (submit) return sdk.batch(changes);
  const preview = [];
  for (const c of changes) {
    const p = await sdk.product(c.id);
    const { title, price, images, description, status, attributes } = p;
    preview.push({
      ...c,
      stale: p.version !== c.version,
      before: { title, price, images, description, status, attributes },
    });
  }
  return { preview, submitted: false };
}
