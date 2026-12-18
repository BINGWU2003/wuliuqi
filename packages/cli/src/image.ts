import { createHash, createHmac } from "node:crypto";
import { readFile, stat } from "node:fs/promises";
import type { createClient } from "@wuliuqi/api-client";
import { CliError } from "./auth";

type Client = ReturnType<typeof createClient>;
type Ticket = Awaited<ReturnType<Client["image"]>>;
export async function uploadImage(
  sdk: Client,
  path: string,
  send: typeof fetch = fetch,
) {
  const info = await stat(path).catch(() => null);
  if (!info?.isFile() || !info.size || info.size > 10485760)
    throw new CliError("INVALID_IMAGE", "请选择不超过 10 MiB 的图片文件");
  const data = await readFile(path);
  const hex = data.subarray(0, 12).toString("hex");
  const type = hex.startsWith("ffd8ff")
    ? "jpeg"
    : hex.startsWith("89504e470d0a1a0a")
      ? "png"
      : /^47494638(37|39)61/.test(hex)
        ? "gif"
        : /^52494646.{8}57454250/.test(hex)
          ? "webp"
          : null;
  if (!type)
    throw new CliError("INVALID_IMAGE", "仅支持 JPEG、PNG、GIF 或 WebP");
  const contentType = `image/${type}` as const;
  const ticket = await sdk.image({
    fileName: "image." + type,
    contentType,
    size: data.length,
  });
  const { bucket, region, key, credentials, url } = ticket;
  if (
    !/^[a-z0-9-]+-\d+$/.test(bucket) ||
    !/^[a-z0-9-]+$/.test(region) ||
    !/^accounts\/[a-z0-9_-]+\.[a-z]+$/i.test(key) ||
    ticket.contentType !== contentType ||
    ticket.size !== data.length ||
    URL.parse(url)?.protocol !== "https:"
  )
    throw new CliError("INVALID_UPLOAD", "后台上传参数无效", 1);
  const host = bucket + ".cos." + region + ".myqcloud.com";
  const result = await send("https://" + host + "/" + key, {
    method: "PUT",
    headers: {
      "Content-Type": contentType,
      "x-cos-security-token": credentials.sessionToken,
      Authorization: signUpload(ticket, host),
    },
    body: data,
    redirect: "error",
    signal: AbortSignal.timeout(120000),
  });
  if (!result.ok)
    throw new CliError(
      "UPLOAD_FAILED",
      "图片上传失败 (" + result.status + ")",
      1,
    );
  return { url, size: data.length, contentType };
}

// COS v5 PutObject. Only the temporary single-object credential leaves the API.
export function signUpload(t: Ticket, host: string) {
  const times = t.startTime + ";" + t.expiredTime;
  const mac = (key: string, text: string) =>
    createHmac("sha1", key).update(text).digest("hex");
  const digest = createHash("sha1")
    .update(["put", "/" + t.key, "", "host=" + host, ""].join("\n"))
    .digest("hex");
  const signature = mac(
    mac(t.credentials.tmpSecretKey, times),
    ["sha1", times, digest, ""].join("\n"),
  );
  return [
    "q-sign-algorithm=sha1",
    "q-ak=" + t.credentials.tmpSecretId,
    "q-sign-time=" + times,
    "q-key-time=" + times,
    "q-header-list=host",
    "q-url-param-list=",
    "q-signature=" + signature,
  ].join("&");
}
